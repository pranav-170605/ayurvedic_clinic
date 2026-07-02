const { pool } = require('../config/db');

/**
 * Audit Logger helper
 */
async function logReportGeneration(reportType, userId, params) {
  try {
    await pool.query(
      'INSERT INTO reports (report_type, generated_by, parameters) VALUES (?, ?, ?)',
      [reportType, userId, JSON.stringify(params)]
    );
  } catch (error) {
    console.error('Failed to write report audit log:', error);
  }
}

/**
 * Generate Patient Report (complete timeline summary)
 */
exports.getPatientReport = async (req, res) => {
  const { id } = req.params;

  try {
    const [[patient]] = await pool.query('SELECT * FROM patients WHERE id = ?', [id]);
    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const [visits] = await pool.query(
      'SELECT * FROM patient_history WHERE patient_id = ? ORDER BY visit_date DESC',
      [id]
    );

    const [prescriptions] = await pool.query(
      `SELECT p.*, ms.status AS maker_status, ms.cost AS maker_cost, ms.maker_notes 
       FROM prescriptions p
       LEFT JOIN medicine_status ms ON p.id = ms.prescription_id
       WHERE p.patient_id = ? ORDER BY p.date DESC`,
      [id]
    );

    const [treatments] = await pool.query(
      `SELECT ts.*, t.name AS treatment_name 
       FROM treatment_schedule ts
       JOIN treatments t ON ts.treatment_id = t.id
       WHERE ts.patient_id = ? ORDER BY ts.start_date DESC`,
      [id]
    );

    const [followUps] = await pool.query(
      'SELECT * FROM follow_ups WHERE patient_id = ? ORDER BY follow_up_date DESC',
      [id]
    );

    await logReportGeneration('Patient', req.user.id, { patientId: id });

    return res.json({
      patient,
      visits,
      prescriptions,
      treatments,
      followUps
    });

  } catch (error) {
    console.error('Patient report generation error:', error);
    return res.status(500).json({ message: 'Failed to generate Patient Report' });
  }
};

/**
 * Generate Treatment Report (summarize active and completed treatments in date range)
 */
exports.getTreatmentReport = async (req, res) => {
  const { startDate, endDate } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({ message: 'Start date and End date are required' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT ts.*, p.name AS patient_name, t.name AS treatment_name, t.duration_mins
       FROM treatment_schedule ts
       JOIN patients p ON ts.patient_id = p.id
       JOIN treatments t ON ts.treatment_id = t.id
       WHERE ts.start_date BETWEEN ? AND ?
       ORDER BY ts.start_date ASC`,
      [startDate, endDate]
    );

    const [aggregates] = await pool.query(
      `SELECT t.name AS treatment_name, COUNT(ts.id) AS total_count,
              SUM(CASE WHEN ts.status = 'Completed' THEN 1 ELSE 0 END) AS completed_count,
              SUM(CASE WHEN ts.status = 'Scheduled' THEN 1 ELSE 0 END) AS scheduled_count
       FROM treatment_schedule ts
       JOIN treatments t ON ts.treatment_id = t.id
       WHERE ts.start_date BETWEEN ? AND ?
       GROUP BY t.id`,
      [startDate, endDate]
    );

    await logReportGeneration('Treatment', req.user.id, { startDate, endDate });

    return res.json({
      details: rows,
      summary: aggregates
    });
  } catch (error) {
    console.error('Treatment report generation error:', error);
    return res.status(500).json({ message: 'Failed to generate Treatment Report' });
  }
};

/**
 * Generate Medicine Report (cost statements and revenue details)
 */
exports.getMedicineReport = async (req, res) => {
  const { startDate, endDate } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({ message: 'Start date and End date are required' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT p.id AS prescription_id, p.date, pt.name AS patient_name, 
              ms.status, ms.cost, ms.maker_notes, ms.updated_at
       FROM prescriptions p
       JOIN patients pt ON p.patient_id = pt.id
       JOIN medicine_status ms ON p.id = ms.prescription_id
       WHERE p.date BETWEEN ? AND ? AND p.status = 'Ready'
       ORDER BY p.date ASC`,
      [startDate, endDate]
    );

    const [[totals]] = await pool.query(
      `SELECT COUNT(*) AS total_ready_orders, COALESCE(SUM(cost), 0) AS total_cost_collected
       FROM medicine_status 
       WHERE status = 'Ready' AND DATE(updated_at) BETWEEN ? AND ?`,
      [startDate, endDate]
    );

    const [popularMedicines] = await pool.query(
      `SELECT m.name, COUNT(*) AS times_prescribed, SUM(m.quantity) AS total_qty
       FROM medicines m
       JOIN prescriptions p ON m.prescription_id = p.id
       WHERE p.date BETWEEN ? AND ?
       GROUP BY m.name
       ORDER BY total_qty DESC LIMIT 15`,
      [startDate, endDate]
    );

    await logReportGeneration('Medicine', req.user.id, { startDate, endDate });

    return res.json({
      details: rows,
      totals,
      popularMedicines
    });
  } catch (error) {
    console.error('Medicine report generation error:', error);
    return res.status(500).json({ message: 'Failed to generate Medicine Report' });
  }
};

/**
 * Generate Follow-up Report (scheduled consultations review)
 */
exports.getFollowUpReport = async (req, res) => {
  const { startDate, endDate } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({ message: 'Start date and End date are required' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT f.*, p.name AS patient_name, p.mobile AS patient_mobile
       FROM follow_ups f
       JOIN patients p ON f.patient_id = p.id
       WHERE f.follow_up_date BETWEEN ? AND ?
       ORDER BY f.follow_up_date ASC`,
      [startDate, endDate]
    );

    const [[summary]] = await pool.query(
      `SELECT COUNT(*) AS total_follow_ups,
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END) AS scheduled,
              SUM(CASE WHEN status = 'Missed' THEN 1 ELSE 0 END) AS missed
       FROM follow_ups
       WHERE follow_up_date BETWEEN ? AND ?`,
      [startDate, endDate]
    );

    await logReportGeneration('Follow-up', req.user.id, { startDate, endDate });

    return res.json({
      details: rows,
      summary
    });
  } catch (error) {
    console.error('Follow-up report generation error:', error);
    return res.status(500).json({ message: 'Failed to generate Follow-up Report' });
  }
};

/**
 * Generate Daily Report (composite for a single day)
 */
exports.getDailyReport = async (req, res) => {
  const { date } = req.query;
  const targetDate = date || new Date().toISOString().slice(0, 10);

  try {
    // Visits today
    const [visits] = await pool.query(
      `SELECT ph.*, p.name AS patient_name FROM patient_history ph
       JOIN patients p ON ph.patient_id = p.id
       WHERE ph.visit_date = ?`,
      [targetDate]
    );

    // Treatments scheduled for today
    const [treatments] = await pool.query(
      `SELECT ts.*, p.name AS patient_name, t.name AS treatment_name
       FROM treatment_schedule ts
       JOIN patients p ON ts.patient_id = p.id
       JOIN treatments t ON ts.treatment_id = t.id
       WHERE ? BETWEEN ts.start_date AND DATE_ADD(ts.start_date, INTERVAL ts.number_of_days - 1 DAY)
       AND ts.status = 'Scheduled'`,
      [targetDate]
    );

    // Medicines readied today
    const [medicinesReadied] = await pool.query(
      `SELECT ms.*, p.name AS patient_name, pr.diagnosis
       FROM medicine_status ms
       JOIN prescriptions pr ON ms.prescription_id = pr.id
       JOIN patients p ON pr.patient_id = p.id
       WHERE ms.status = 'Ready' AND DATE(ms.updated_at) = ?`,
      [targetDate]
    );

    // Calculate revenue
    const revenue = medicinesReadied.reduce((sum, item) => sum + parseFloat(item.cost || 0), 0);

    await logReportGeneration('Daily', req.user.id, { date: targetDate });

    return res.json({
      date: targetDate,
      visits,
      treatmentsCount: treatments.length,
      treatments,
      medicinesCount: medicinesReadied.length,
      medicinesReadied,
      revenue
    });
  } catch (error) {
    console.error('Daily report generation error:', error);
    return res.status(500).json({ message: 'Failed to generate Daily Report' });
  }
};

/**
 * Generate Monthly Report (financial and clinical aggregation)
 */
exports.getMonthlyReport = async (req, res) => {
  const { year, month } = req.query;

  if (!year || !month) {
    const d = new Date();
    return res.status(400).json({ 
      message: 'Year and Month are required parameters',
      suggestion: `?year=${d.getFullYear()}&month=${String(d.getMonth() + 1).padStart(2, '0')}`
    });
  }

  const startOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
  const endOfMonth = `${year}-${String(month).padStart(2, '0')}-31`; // MySQL BETWEEN will handle date bounds or we can query using date functions

  try {
    // 1. Visit Count
    const [[visitStats]] = await pool.query(
      `SELECT COUNT(*) AS count FROM patient_history 
       WHERE YEAR(visit_date) = ? AND MONTH(visit_date) = ?`,
      [year, month]
    );

    // 2. Scheduled Treatments count
    const [[treatmentStats]] = await pool.query(
      `SELECT COUNT(*) AS count FROM treatment_schedule 
       WHERE YEAR(start_date) = ? AND MONTH(start_date) = ?`,
      [year, month]
    );

    // 3. Medicines completed count and total revenue
    const [[medicineStats]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(cost), 0) AS revenue 
       FROM medicine_status 
       WHERE status = 'Ready' AND YEAR(updated_at) = ? AND MONTH(updated_at) = ?`,
      [year, month]
    );

    // 4. Follow-up count
    const [[followUpStats]] = await pool.query(
      `SELECT COUNT(*) AS count, 
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 'Missed' THEN 1 ELSE 0 END) AS missed
       FROM follow_ups
       WHERE YEAR(follow_up_date) = ? AND MONTH(follow_up_date) = ?`,
      [year, month]
    );

    // 5. Daily visit breakdown chart data
    const [visitsTrend] = await pool.query(
      `SELECT DAY(visit_date) AS day, COUNT(*) AS visits 
       FROM patient_history 
       WHERE YEAR(visit_date) = ? AND MONTH(visit_date) = ?
       GROUP BY DAY(visit_date)
       ORDER BY day ASC`,
      [year, month]
    );

    await logReportGeneration('Monthly', req.user.id, { year, month });

    return res.json({
      year,
      month,
      aggregates: {
        totalVisits: visitStats.count,
        totalTreatmentsScheduled: treatmentStats.count,
        totalMedicinesPrepared: medicineStats.count,
        medicineRevenue: parseFloat(medicineStats.revenue),
        totalFollowUps: followUpStats.count,
        completedFollowUps: parseInt(followUpStats.completed || 0),
        missedFollowUps: parseInt(followUpStats.missed || 0)
      },
      visitsTrend
    });

  } catch (error) {
    console.error('Monthly report generation error:', error);
    return res.status(500).json({ message: 'Failed to generate Monthly Report' });
  }
};
