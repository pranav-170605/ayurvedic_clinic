const { pool } = require('../config/db');

/**
 * Fetch Ayurvedic treatments catalog
 */
exports.getTreatmentsCatalog = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM treatments ORDER BY name ASC');
    return res.json(rows);
  } catch (error) {
    console.error('Fetch treatments catalog error:', error);
    return res.status(500).json({ message: 'Failed to retrieve treatments catalog' });
  }
};

/**
 * Schedule a treatment for a patient (Doctor role)
 */
exports.scheduleTreatment = async (req, res) => {
  const { patient_id, treatment_id, start_date, number_of_days, schedule, special_instructions } = req.body;

  if (!patient_id || !treatment_id || !start_date || !number_of_days) {
    return res.status(400).json({ message: 'Patient, treatment, start date, and duration are required' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Fetch treatment and patient names
    const [[treatment]] = await connection.query('SELECT name FROM treatments WHERE id = ?', [treatment_id]);
    const [[patient]] = await connection.query('SELECT name, mobile FROM patients WHERE id = ?', [patient_id]);

    if (!treatment || !patient) {
      await connection.rollback();
      return res.status(404).json({ message: 'Patient or Treatment type not found' });
    }

    // 2. Insert into treatment_schedule
    const [scheduleResult] = await connection.query(
      `INSERT INTO treatment_schedule (patient_id, treatment_id, start_date, number_of_days, schedule, special_instructions, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Scheduled')`,
      [patient_id, treatment_id, start_date, number_of_days, schedule || 'Daily', special_instructions || null]
    );

    // 3. Create simulated patient SMS reminder
    const smsMessage = `Dear ${patient.name}, your Ayurvedic treatment (${treatment.name}) is scheduled to start on ${start_date} for ${number_of_days} days. Please visit according to the schedule: ${schedule || 'Daily'}. Shri Vishwashraddha Ayurveda.`;
    
    await connection.query(
      `INSERT INTO sms_reminders (patient_id, type, message, status, scheduled_time)
       VALUES (?, 'Treatment', ?, 'Pending', ?)`,
      [patient_id, smsMessage, `${start_date} 08:00:00`] // Schedule for morning of treatment start date
    );

    await connection.commit();
    return res.status(201).json({
      message: 'Treatment scheduled successfully',
      scheduleId: scheduleResult.insertId
    });

  } catch (error) {
    await connection.rollback();
    console.error('Schedule treatment transaction error:', error);
    return res.status(500).json({ message: 'Failed to schedule treatment' });
  } finally {
    connection.release();
  }
};

/**
 * Schedule a follow-up appointment (Doctor role)
 */
exports.scheduleFollowUp = async (req, res) => {
  const { patient_id, follow_up_date, reason } = req.body;

  if (!patient_id || !follow_up_date) {
    return res.status(400).json({ message: 'Patient ID and follow-up date are required' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Fetch patient details
    const [[patient]] = await connection.query('SELECT name, mobile FROM patients WHERE id = ?', [patient_id]);
    if (!patient) {
      await connection.rollback();
      return res.status(404).json({ message: 'Patient not found' });
    }

    // 2. Insert into follow_ups
    const [result] = await connection.query(
      `INSERT INTO follow_ups (patient_id, follow_up_date, reason, status)
       VALUES (?, ?, ?, 'Scheduled')`,
      [patient_id, follow_up_date, reason || null]
    );

    // 3. Create simulated patient SMS reminder
    const smsMessage = `Dear ${patient.name}, you have a follow-up consultation with Dr. Praveen scheduled on ${follow_up_date}. Please contact the clinic if you need to reschedule. Shri Vishwashraddha Ayurveda.`;
    
    // Set schedule time to 1 day before the follow-up at 9:00 AM
    const scheduledReminderDate = new Date(follow_up_date);
    scheduledReminderDate.setDate(scheduledReminderDate.getDate() - 1);
    const scheduledTimeStr = scheduledReminderDate.toISOString().slice(0, 10) + ' 09:00:00';

    await connection.query(
      `INSERT INTO sms_reminders (patient_id, type, message, status, scheduled_time)
       VALUES (?, 'FollowUp', ?, 'Pending', ?)`,
      [patient_id, smsMessage, scheduledTimeStr]
    );

    await connection.commit();
    return res.status(201).json({
      message: 'Follow-up scheduled successfully',
      followUpId: result.insertId
    });

  } catch (error) {
    await connection.rollback();
    console.error('Schedule follow-up error:', error);
    return res.status(500).json({ message: 'Failed to schedule follow-up' });
  } finally {
    connection.release();
  }
};
