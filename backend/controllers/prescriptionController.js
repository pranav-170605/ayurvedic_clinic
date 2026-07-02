const { pool } = require('../config/db');

/**
 * Doctor creates a new visit entry: saves patient history AND creates prescription (Draft or Sent)
 */
exports.createPrescription = async (req, res) => {
  const { patient_id, visit_date, symptoms, diagnosis, notes, status, medicines } = req.body;
  const doctor_id = req.user.id; // From auth token

  if (!patient_id || !visit_date || !diagnosis) {
    return res.status(400).json({ message: 'Patient ID, date, and diagnosis are required' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Create Patient Visit History record
    const [historyResult] = await connection.query(
      `INSERT INTO patient_history (patient_id, visit_date, symptoms, diagnosis, notes) 
       VALUES (?, ?, ?, ?, ?)`,
      [patient_id, visit_date, symptoms || null, diagnosis, notes || null]
    );

    // 2. Create Prescription record
    // Status can be 'Draft' or 'Sent' (visible to maker)
    const prescStatus = status === 'Sent' ? 'Sent' : 'Draft';
    const [prescResult] = await connection.query(
      `INSERT INTO prescriptions (patient_id, doctor_id, date, diagnosis, status, total_cost) 
       VALUES (?, ?, ?, ?, ?, 0.00)`,
      [patient_id, doctor_id, visit_date, diagnosis, prescStatus]
    );
    const prescriptionId = prescResult.insertId;

    // 3. Create Medicine line items
    if (Array.isArray(medicines) && medicines.length > 0) {
      for (const med of medicines) {
        if (!med.name || !med.quantity) continue;
        await connection.query(
          `INSERT INTO medicines (prescription_id, name, dosage, duration, quantity, instructions)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [prescriptionId, med.name.trim(), med.dosage || '1-0-1', med.duration || '7 days', med.quantity, med.instructions || '']
        );
      }
    }

    // 4. Create Medicine Maker workflow tracker (medicine_status)
    // If the doctor draft-saves, status is 'Pending' but visibility on maker board is filtered by prescriptions.status = 'Sent'
    await connection.query(
      `INSERT INTO medicine_status (prescription_id, status, cost, maker_notes)
       VALUES (?, 'Pending', 0.00, 'Awaiting prescription confirmation')`,
      [prescriptionId]
    );

    // 5. Create notifications if sent immediately
    if (prescStatus === 'Sent') {
      // Find Medicine Maker user ID to send alert
      const [makerRows] = await connection.query('SELECT id FROM users WHERE role = "MedicineMaker"');
      for (const maker of makerRows) {
        await connection.query(
          `INSERT INTO notifications (user_id, message, type) 
           VALUES (?, ?, ?)`,
          [maker.id, `New prescription sent by Dr. Praveen for diagnosis: ${diagnosis}`, 'new_prescription']
        );
      }
    }

    await connection.commit();
    return res.status(201).json({
      message: prescStatus === 'Sent' ? 'Prescription sent to Medicine Maker' : 'Prescription saved as Draft',
      prescriptionId,
      historyId: historyResult.insertId
    });

  } catch (error) {
    await connection.rollback();
    console.error('Create prescription transaction error:', error);
    return res.status(500).json({ message: 'Failed to create prescription visit record' });
  } finally {
    connection.release();
  }
};

/**
 * Doctor explicitly sends a Draft prescription to the Medicine Maker
 */
exports.sendPrescription = async (req, res) => {
  const { id } = req.params;

  try {
    // Check if prescription exists and is in Draft status
    const [rows] = await pool.query(
      `SELECT p.*, pt.name AS patient_name 
       FROM prescriptions p
       JOIN patients pt ON p.patient_id = pt.id
       WHERE p.id = ?`, 
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Prescription not found' });
    }

    const prescription = rows[0];
    if (prescription.status !== 'Draft') {
      return res.status(400).json({ message: `Prescription status is already '${prescription.status}'` });
    }

    // Update prescription status to Sent
    await pool.query('UPDATE prescriptions SET status = "Sent" WHERE id = ?', [id]);

    // Send notifications to Medicine Maker users
    const [makerRows] = await pool.query('SELECT id FROM users WHERE role = "MedicineMaker"');
    for (const maker of makerRows) {
      await pool.query(
        `INSERT INTO notifications (user_id, message, type) 
         VALUES (?, ?, ?)`,
        [maker.id, `New prescription order sent for patient: ${prescription.patient_name}`, 'new_prescription']
      );
    }

    return res.json({ message: 'Prescription sent to Medicine Maker dashboard successfully' });
  } catch (error) {
    console.error('Send prescription error:', error);
    return res.status(500).json({ message: 'Failed to send prescription' });
  }
};

/**
 * Medicine Maker reads all pending orders sent by the doctor
 * Shows orders that are status = 'Sent' in prescriptions table
 */
exports.getPendingPrescriptions = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.id AS prescription_id, p.date, p.diagnosis, p.status AS presc_status,
              pt.id AS patient_id, pt.name AS patient_name, pt.mobile AS patient_mobile, pt.age, pt.gender,
              ms.status AS maker_status, ms.cost, ms.maker_notes, ms.updated_at
       FROM prescriptions p
       JOIN patients pt ON p.patient_id = pt.id
       JOIN medicine_status ms ON p.id = ms.prescription_id
       WHERE p.status = 'Sent' AND ms.status != 'Ready'
       ORDER BY p.date DESC`
    );

    // Fetch medicines for each pending order
    for (let i = 0; i < rows.length; i++) {
      const [medicines] = await pool.query(
        'SELECT * FROM medicines WHERE prescription_id = ?',
        [rows[i].prescription_id]
      );
      rows[i].medicines = medicines;
    }

    return res.json(rows);
  } catch (error) {
    console.error('Get pending prescriptions error:', error);
    return res.status(500).json({ message: 'Failed to fetch pending prescriptions' });
  }
};

/**
 * Medicine Maker updates the preparation status / cost of an order
 */
exports.updateStatus = async (req, res) => {
  const { id } = req.params; // prescription_id
  const { status, cost, maker_notes } = req.body;

  if (!status) {
    return res.status(400).json({ message: 'Status is required' });
  }

  // Allowed statuses
  const validStatuses = ['Accepted', 'Preparing', 'Ready'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: 'Invalid status. Must be Accepted, Preparing, or Ready' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Get prescription and patient details
    const [prescRows] = await connection.query(
      `SELECT p.id, p.patient_id, p.doctor_id, pt.name AS patient_name, pt.mobile AS patient_mobile
       FROM prescriptions p
       JOIN patients pt ON p.patient_id = pt.id
       WHERE p.id = ?`,
      [id]
    );

    if (prescRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Prescription order not found' });
    }

    const { patient_id, doctor_id, patient_name, patient_mobile } = prescRows[0];

    // Update medicine_status
    const updateFields = { status };
    if (cost !== undefined) updateFields.cost = parseFloat(cost) || 0.00;
    if (maker_notes !== undefined) updateFields.maker_notes = maker_notes;

    await connection.query(
      `UPDATE medicine_status 
       SET status = ?, cost = ?, maker_notes = ? 
       WHERE prescription_id = ?`,
      [updateFields.status, updateFields.cost || 0.00, updateFields.maker_notes || null, id]
    );

    // If marked Ready, update core prescription table cost and status
    if (status === 'Ready') {
      const finalCost = parseFloat(cost) || 0.00;
      await connection.query(
        'UPDATE prescriptions SET status = "Ready", total_cost = ? WHERE id = ?',
        [finalCost, id]
      );

      // Create notification for Doctor
      await connection.query(
        `INSERT INTO notifications (user_id, message, type) 
         VALUES (?, ?, ?)`,
        [
          doctor_id,
          `Medicines are READY for patient: ${patient_name}. Preparation cost is Rs. ${finalCost.toFixed(2)}.`,
          'medicine_ready'
        ]
      );

      // Create simulated patient SMS reminder
      const smsMessage = `Dear ${patient_name}, your Ayurvedic medicines from Shri Vishwashraddha Ayurveda Chikitsalaya are ready. Cost: Rs. ${finalCost.toFixed(2)}. Please collect them. Dr. Praveen.`;
      await connection.query(
        `INSERT INTO sms_reminders (patient_id, type, message, status, scheduled_time, sent_time)
         VALUES (?, 'MedicineReady', ?, 'Sent', NOW(), NOW())`,
        [patient_id, smsMessage]
      );
    }

    await connection.commit();
    return res.json({ 
      message: `Prescription status updated to ${status} successfully`,
      status,
      cost
    });

  } catch (error) {
    await connection.rollback();
    console.error('Update status transaction error:', error);
    return res.status(500).json({ message: 'Failed to update order status' });
  } finally {
    connection.release();
  }
};

/**
 * Get Medicine Maker dashboard statistics
 */
exports.getMakerStats = async (req, res) => {
  try {
    const [[pendingCount]] = await pool.query(
      `SELECT COUNT(*) AS count FROM prescriptions p
       JOIN medicine_status ms ON p.id = ms.prescription_id
       WHERE p.status = 'Sent' AND ms.status IN ('Pending', 'Accepted', 'Preparing')`
    );

    const [[completedCount]] = await pool.query(
      `SELECT COUNT(*) AS count FROM prescriptions p
       JOIN medicine_status ms ON p.id = ms.prescription_id
       WHERE p.status = 'Ready' AND DATE(ms.updated_at) = CURRENT_DATE()`
    );

    const [[totalCostToday]] = await pool.query(
      `SELECT COALESCE(SUM(cost), 0) AS sum FROM medicine_status
       WHERE status = 'Ready' AND DATE(updated_at) = CURRENT_DATE()`
    );

    return res.json({
      pendingOrders: pendingCount.count,
      completedToday: completedCount.count,
      revenueToday: totalCostToday.sum
    });
  } catch (error) {
    console.error('Get maker stats error:', error);
    return res.status(500).json({ message: 'Failed to fetch dashboard stats' });
  }
};
