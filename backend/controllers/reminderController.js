const { pool } = require('../config/db');

/**
 * Fetch in-app notifications for current logged-in user
 */
exports.getInAppNotifications = async (req, res) => {
  const userId = req.user.id;

  try {
    const [rows] = await pool.query(
      `SELECT * FROM notifications 
       WHERE user_id = ? OR user_id IS NULL 
       ORDER BY created_at DESC LIMIT 30`,
      [userId]
    );
    return res.json(rows);
  } catch (error) {
    console.error('Fetch notifications error:', error);
    return res.status(500).json({ message: 'Failed to retrieve notifications' });
  }
};

/**
 * Mark in-app notification as read
 */
exports.markNotificationRead = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    const [result] = await pool.query(
      'UPDATE notifications SET is_read = TRUE WHERE id = ? AND (user_id = ? OR user_id IS NULL)',
      [id, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Notification not found or access denied' });
    }

    return res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Mark notification read error:', error);
    return res.status(500).json({ message: 'Failed to update notification status' });
  }
};

/**
 * Get simulated patient SMS logs (for auditing/demonstration)
 */
exports.getSMSRemindersLog = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT sr.*, p.name AS patient_name, p.mobile AS patient_mobile 
       FROM sms_reminders sr
       JOIN patients p ON sr.patient_id = p.id
       ORDER BY sr.created_at DESC LIMIT 50`
    );
    return res.json(rows);
  } catch (error) {
    console.error('Fetch SMS reminders log error:', error);
    return res.status(500).json({ message: 'Failed to retrieve SMS logs' });
  }
};

/**
 * Compile all Doctor Dashboard widgets data in a single request
 */
exports.getDoctorDashboardData = async (req, res) => {
  try {
    const todayStr = new Date().toISOString().slice(0, 10);

    // 1. Today's Patient Visits (from patient_history)
    const [todayVisits] = await pool.query(
      `SELECT ph.*, p.name AS patient_name, p.mobile AS patient_mobile, p.age, p.gender
       FROM patient_history ph
       JOIN patients p ON ph.patient_id = p.id
       WHERE ph.visit_date = ?
       ORDER BY ph.created_at DESC`,
      [todayStr]
    );

    // 2. Today's Treatment Schedules active (start_date <= today and start_date + days >= today)
    const [todayTreatments] = await pool.query(
      `SELECT ts.*, p.name AS patient_name, t.name AS treatment_name
       FROM treatment_schedule ts
       JOIN patients p ON ts.patient_id = p.id
       JOIN treatments t ON ts.treatment_id = t.id
       WHERE ? BETWEEN ts.start_date AND DATE_ADD(ts.start_date, INTERVAL ts.number_of_days - 1 DAY)
         AND ts.status = 'Scheduled'
       ORDER BY ts.created_at DESC`,
      [todayStr]
    );

    // 3. Pending Medicines (prescriptions with status 'Sent' and maker status not 'Ready')
    const [pendingMedicines] = await pool.query(
      `SELECT p.id, p.date, p.diagnosis, pt.name AS patient_name, ms.status AS maker_status
       FROM prescriptions p
       JOIN patients pt ON p.patient_id = pt.id
       JOIN medicine_status ms ON p.id = ms.prescription_id
       WHERE p.status = 'Sent' AND ms.status != 'Ready'
       ORDER BY p.date DESC`
    );

    // 4. Upcoming Follow-ups (scheduled for today)
    const [todayFollowUps] = await pool.query(
      `SELECT f.*, p.name AS patient_name, p.mobile AS patient_mobile
       FROM follow_ups f
       JOIN patients p ON f.patient_id = p.id
       WHERE f.follow_up_date = ? AND f.status = 'Scheduled'
       ORDER BY f.created_at DESC`,
      [todayStr]
    );

    // 5. Recent Patients registered
    const [recentPatients] = await pool.query(
      `SELECT * FROM patients 
       ORDER BY id DESC LIMIT 6`
    );

    // 6. Latest unread Notifications for this doctor
    const [unreadNotifications] = await pool.query(
      `SELECT * FROM notifications 
       WHERE (user_id = ? OR user_id IS NULL) AND is_read = FALSE
       ORDER BY created_at DESC LIMIT 10`,
      [req.user.id]
    );

    // 7. General statistics for counter widgets
    const [[totalPatientsCount]] = await pool.query('SELECT COUNT(*) AS count FROM patients');
    const [[pendingMedsCount]] = await pool.query(
      `SELECT COUNT(*) AS count FROM prescriptions p
       JOIN medicine_status ms ON p.id = ms.prescription_id
       WHERE p.status = 'Sent' AND ms.status != 'Ready'`
    );
    const [[activeTreatmentsCount]] = await pool.query(
      `SELECT COUNT(*) AS count FROM treatment_schedule WHERE status = 'Scheduled'`
    );

    return res.json({
      todayVisits,
      todayTreatments,
      pendingMedicines,
      todayFollowUps,
      recentPatients,
      notifications: unreadNotifications,
      stats: {
        totalPatients: totalPatientsCount.count,
        pendingMedicines: pendingMedsCount.count,
        activeTreatments: activeTreatmentsCount.count
      }
    });

  } catch (error) {
    console.error('Fetch doctor dashboard data error:', error);
    return res.status(500).json({ message: 'Failed to compile dashboard data' });
  }
};
