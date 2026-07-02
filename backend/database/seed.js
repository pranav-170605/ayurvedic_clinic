const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function runSeed() {
  console.log('Starting AyurSmart Database Seeding...');

  // 1. Connect to MySQL without database parameter to create DB if needed
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASS !== undefined ? process.env.DB_PASS : ''
    });
    console.log('Connected to MySQL server.');
  } catch (err) {
    console.error('CRITICAL: Cannot connect to MySQL server. Please ensure WAMP/MAMP is active.');
    console.error(err.message);
    process.exit(1);
  }

  // 2. Read schema.sql file
  const schemaPath = path.join(__dirname, 'schema.sql');
  if (!fs.existsSync(schemaPath)) {
    console.error(`CRITICAL: schema.sql file not found at ${schemaPath}`);
    process.exit(1);
  }

  const sqlContent = fs.readFileSync(schemaPath, 'utf8');

  // 3. Split SQL by semicolons to execute statements sequentially
  // Remove SQL comments (both single line -- and multiline /* */)
  let cleanSql = sqlContent
    .replace(/\/\*[\s\S]*?\*\//g, '') // remove /* ... */ comments
    .replace(/--.*$/gm, '');          // remove -- ... comments

  const sqlStatements = cleanSql
    .split(';')
    .map(stmt => stmt.trim())
    .filter(stmt => stmt.length > 0);

  console.log(`Parsed ${sqlStatements.length} SQL statements from schema.sql`);

  for (let i = 0; i < sqlStatements.length; i++) {
    const statement = sqlStatements[i];
    try {
      // Execute each statement
      await connection.query(statement);
    } catch (err) {
      console.error(`Error executing statement #${i + 1}:`);
      console.error(statement);
      console.error(err.message);
      // Don't process exit here, let's try to proceed
    }
  }
  console.log('Database and tables setup completed.');

  // Reconnect using the specific database pool now
  const dbPool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS !== undefined ? process.env.DB_PASS : '',
    database: process.env.DB_NAME || 'ayursmart'
  });

  try {
    // 4. Hash passwords for users
    console.log('Hashing passwords for demo accounts...');
    const docPasswordHash = await bcrypt.hash('doctor123', 10);
    const makerPasswordHash = await bcrypt.hash('maker123', 10);

    // Insert Default Users
    console.log('Inserting default users (doctor and medicine maker)...');
    await dbPool.query(
      `INSERT INTO users (username, password_hash, role, name) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=name`,
      ['doctor', docPasswordHash, 'Doctor', 'Dr. Praveen']
    );
    await dbPool.query(
      `INSERT INTO users (username, password_hash, role, name) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=name`,
      ['maker', makerPasswordHash, 'MedicineMaker', 'Anand (Medicine Maker)']
    );

    // Get the User IDs
    const [[docUser]] = await dbPool.query('SELECT id FROM users WHERE username = "doctor"');
    const [[makerUser]] = await dbPool.query('SELECT id FROM users WHERE username = "maker"');

    // 5. Seed standard treatments
    console.log('Seeding standard Ayurvedic treatments catalog...');
    const standardTreatments = [
      ['Panchakarma', 'Complete 5-stage detoxification and rejuvenation therapy targeting toxic accumulation.', 60],
      ['Shirodhara', 'Continuous pouring of warm medicated herbal oil on the forehead to calm the nervous system.', 45],
      ['Abhyanga', 'Full-body rhythmic massage using custom-blend hot medicated oils to relieve fatigue.', 60],
      ['Nasya', 'Nasal administration of herbal drops to clear sinus pathways and alleviate chronic migraines.', 30],
      ['Basti', 'Medicated enema therapy to balance Vata dosha and alleviate lower back stiffness.', 45],
      ['Udvartana', 'Vigorous dry powder lymphatic massage to aid weight management and improve circulation.', 50]
    ];

    for (const treatment of standardTreatments) {
      await dbPool.query(
        'INSERT INTO treatments (name, description, duration_mins) VALUES (?, ?, ?)',
        treatment
      );
    }

    // 6. Seed mock patients
    console.log('Seeding initial mock patients and medical histories...');
    const patients = [
      ['Aravind Kumar', '9876543210', 'aravind@gmail.com', 42, 'Male', '12, MG Road, Bengaluru'],
      ['Sita Lakshmi', '9876543211', 'sitalakshmi@yahoo.com', 38, 'Female', '45, Jayanagar 4th Block, Bengaluru'],
      ['Rahul Sharma', '9876543212', 'rahul.s@outlook.com', 29, 'Male', '102, HSR Layout, Bengaluru']
    ];

    const patientIds = [];
    for (const patient of patients) {
      const [res] = await dbPool.query(
        'INSERT INTO patients (name, mobile, email, age, gender, address) VALUES (?, ?, ?, ?, ?, ?)',
        patient
      );
      patientIds.push(res.insertId);
    }

    // 7. Seed medical history for Patient 1 (Aravind Kumar)
    console.log('Seeding histories and follow-ups...');
    await dbPool.query(
      `INSERT INTO patient_history (patient_id, visit_date, symptoms, diagnosis, notes) 
       VALUES (?, '2026-06-15', ?, ?, ?)`,
      [
        patientIds[0],
        'Chronic lower back pain, morning stiffness, disturbed sleep.',
        'Kati Shoola (Vata imbalance due to sedentary lifestyle)',
        'Recommended Abhyanga for 7 days and daily medication. Advised stretching.'
      ]
    );

    await dbPool.query(
      `INSERT INTO patient_history (patient_id, visit_date, symptoms, diagnosis, notes) 
       VALUES (?, '2026-06-30', ?, ?, ?)`,
      [
        patientIds[0],
        'Pain reduced by 40%. Stiffness only occasionally in the morning.',
        'Kati Shoola (Improving Vata balance)',
        'Continue medicines, schedule next follow-up in two weeks.'
      ]
    );

    // 8. Seed medicine prescriptions for Patient 1 (visit on 15 June - completed, visit on 30 June - pending cost estimation)
    // Presc 1 - Completed historical prescription
    const [prescRes1] = await dbPool.query(
      `INSERT INTO prescriptions (patient_id, doctor_id, date, diagnosis, status, total_cost) 
       VALUES (?, ?, '2026-06-15', ?, 'Ready', 850.00)`,
      [patientIds[0], docUser.id, 'Kati Shoola (Vata imbalance)', 'Ready']
    );

    await dbPool.query(
      `INSERT INTO medicines (prescription_id, name, dosage, duration, quantity, instructions)
       VALUES 
       (?, 'Ashwagandha Churna', '1 tsp', '15 days', 1, 'Twice daily with warm milk'),
       (?, 'Dhanwantharam Thailam', '10ml', '7 days', 1, 'Apply warm locally over lower back before bath')`,
      [prescRes1.insertId, prescRes1.insertId]
    );

    await dbPool.query(
      `INSERT INTO medicine_status (prescription_id, status, cost, maker_notes)
       VALUES (?, 'Ready', 850.00, 'Hand-blended fresh herbs')`,
      [prescRes1.insertId]
    );

    // Presc 2 - Draft prescription from today (waiting to be explicitly sent by doctor)
    const [prescRes2] = await dbPool.query(
      `INSERT INTO prescriptions (patient_id, doctor_id, date, diagnosis, status, total_cost) 
       VALUES (?, ?, '2026-06-30', ?, 'Draft', 0.00)`,
      [patientIds[0], docUser.id, 'Kati Shoola (Vata imbalance) - Refill', 'Draft']
    );

    await dbPool.query(
      `INSERT INTO medicines (prescription_id, name, dosage, duration, quantity, instructions)
       VALUES (?, 'Ashwagandha Churna Refill', '1 tsp', '30 days', 2, 'Twice daily with warm milk')`,
      [prescRes2.insertId]
    );

    await dbPool.query(
      `INSERT INTO medicine_status (prescription_id, status, cost, maker_notes)
       VALUES (?, 'Pending', 0.00, 'Awaiting prescription transmission from doctor')`,
      [prescRes2.insertId]
    );

    // 9. Seed active treatment schedules
    const [[treatmentAbhyanga]] = await dbPool.query('SELECT id FROM treatments WHERE name = "Abhyanga"');
    await dbPool.query(
      `INSERT INTO treatment_schedule (patient_id, treatment_id, start_date, number_of_days, schedule, special_instructions, status)
       VALUES (?, ?, '2026-06-16', 7, 'Daily', 'Focus rhythmically on lower back lumbar region.', 'Completed')`,
      [patientIds[0], treatmentAbhyanga.id]
    );

    // 10. Seed follow ups
    await dbPool.query(
      `INSERT INTO follow_ups (patient_id, follow_up_date, reason, status)
       VALUES (?, '2026-07-14', 'Review pain progress and determine further herbals', 'Scheduled')`,
      [patientIds[0]]
    );

    // 11. Seed notifications
    await dbPool.query(
      `INSERT INTO notifications (user_id, message, type, is_read)
       VALUES (?, 'Welcome to AyurSmart! System database initialized successfully.', 'general', FALSE)`,
      [docUser.id]
    );

    // 12. Seed simulated SMS reminders log
    await dbPool.query(
      `INSERT INTO sms_reminders (patient_id, type, message, status, scheduled_time, sent_time)
       VALUES (?, 'FollowUp', 'Dear Aravind Kumar, you have a follow-up scheduled with Dr. Praveen on 2026-07-14. Shri Vishwashraddha Ayurveda.', 'Sent', '2026-06-30 09:00:00', '2026-06-30 09:05:00')`,
      [patientIds[0]]
    );

    console.log('Database Seeding successfully completed!');
  } catch (err) {
    console.error('Error during database seeding insertion:');
    console.error(err);
  } finally {
    await dbPool.end();
    await connection.end();
  }
}

runSeed();
