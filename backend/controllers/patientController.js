const { pool } = require('../config/db');

/**
 * Register a new patient
 */
exports.createPatient = async (req, res) => {
  const { name, mobile, email, age, gender, address } = req.body;

  if (!name || !mobile) {
    return res.status(400).json({ message: 'Patient name and mobile number are required' });
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO patients (name, mobile, email, age, gender, address) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name.trim(), mobile.trim(), email ? email.trim() : null, age || null, gender || null, address ? address.trim() : null]
    );

    return res.status(201).json({
      message: 'Patient registered successfully',
      patientId: result.insertId
    });
  } catch (error) {
    console.error('Create patient error:', error);
    return res.status(500).json({ message: 'Failed to register patient' });
  }
};

/**
 * Edit patient details
 */
exports.updatePatient = async (req, res) => {
  const { id } = req.params;
  const { name, mobile, email, age, gender, address } = req.body;

  if (!name || !mobile) {
    return res.status(400).json({ message: 'Patient name and mobile number are required' });
  }

  try {
    const [result] = await pool.query(
      `UPDATE patients SET name = ?, mobile = ?, email = ?, age = ?, gender = ?, address = ?
       WHERE id = ?`,
      [name.trim(), mobile.trim(), email ? email.trim() : null, age || null, gender || null, address ? address.trim() : null, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    return res.json({ message: 'Patient details updated successfully' });
  } catch (error) {
    console.error('Update patient error:', error);
    return res.status(500).json({ message: 'Failed to update patient details' });
  }
};

/**
 * Search patients by name or mobile number (for quick results/autocomplete)
 */
exports.searchPatients = async (req, res) => {
  const { q } = req.query;

  if (!q) {
    // Return empty or recent 10 patients
    try {
      const [rows] = await pool.query('SELECT * FROM patients ORDER BY id DESC LIMIT 10');
      return res.json(rows);
    } catch (error) {
      console.error('Fetch patients error:', error);
      return res.status(500).json({ message: 'Failed to fetch patients' });
    }
  }

  try {
    const searchTerm = `%${q.trim()}%`;
    const [rows] = await pool.query(
      'SELECT * FROM patients WHERE name LIKE ? OR mobile LIKE ? LIMIT 15',
      [searchTerm, searchTerm]
    );
    return res.json(rows);
  } catch (error) {
    console.error('Search patients error:', error);
    return res.status(500).json({ message: 'Error searching patients' });
  }
};

/**
 * Retrieve patient info + complete medical history across all relevant tables
 */
exports.getPatientHistory = async (req, res) => {
  const { id } = req.params;

  try {
    // 1. Get patient demographics
    const [patientRows] = await pool.query('SELECT * FROM patients WHERE id = ?', [id]);
    if (patientRows.length === 0) {
      return res.status(404).json({ message: 'Patient not found' });
    }
    const patient = patientRows[0];

    // 2. Get clinic visit logs (patient_history)
    const [visitHistory] = await pool.query(
      'SELECT * FROM patient_history WHERE patient_id = ? ORDER BY visit_date DESC',
      [id]
    );

    // 3. Get prescriptions with their medicines and preparation statuses
    const [prescriptions] = await pool.query(
      `SELECT p.*, ms.status AS maker_status, ms.cost AS maker_cost, ms.maker_notes, u.name AS doctor_name 
       FROM prescriptions p
       LEFT JOIN medicine_status ms ON p.id = ms.prescription_id
       LEFT JOIN users u ON p.doctor_id = u.id
       WHERE p.patient_id = ? 
       ORDER BY p.date DESC`,
      [id]
    );

    // Fetch medicines for all prescriptions in one go or per prescription
    for (let i = 0; i < prescriptions.length; i++) {
      const [medicines] = await pool.query(
        'SELECT * FROM medicines WHERE prescription_id = ?',
        [prescriptions[i].id]
      );
      prescriptions[i].medicines = medicines;
    }

    // 4. Get treatment schedules recommended to the patient
    const [treatmentSchedules] = await pool.query(
      `SELECT ts.*, t.name AS treatment_name, t.description AS treatment_description
       FROM treatment_schedule ts
       JOIN treatments t ON ts.treatment_id = t.id
       WHERE ts.patient_id = ?
       ORDER BY ts.start_date DESC`,
      [id]
    );

    // 5. Get follow ups
    const [followUps] = await pool.query(
      'SELECT * FROM follow_ups WHERE patient_id = ? ORDER BY follow_up_date DESC',
      [id]
    );

    // 6. Get SMS log
    const [smsReminders] = await pool.query(
      'SELECT * FROM sms_reminders WHERE patient_id = ? ORDER BY created_at DESC',
      [id]
    );

    // Combine everything into a single comprehensive history payload
    const completeHistory = {
      patient,
      visits: visitHistory,
      prescriptions,
      treatments: treatmentSchedules,
      followUps,
      smsLogs: smsReminders
    };

    return res.json(completeHistory);

  } catch (error) {
    console.error('Get patient history error:', error);
    return res.status(500).json({ message: 'Error retrieving patient medical history' });
  }
};
