const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { testConnection } = require('./config/db');

// Import routes
const authRoutes = require('./routes/auth');
const patientRoutes = require('./routes/patients');
const prescriptionRoutes = require('./routes/prescriptions');
const treatmentRoutes = require('./routes/treatments');
const reminderRoutes = require('./routes/reminders');
const reportRoutes = require('./routes/reports');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS and JSON parsing
app.use(cors());
app.use(express.json());

// Serve uploaded assets static path if needed (e.g. herbal images, PDFs)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve the frontend static files so the entire system can run from a single node port
app.use(express.static(path.join(__dirname, '../frontend')));

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/treatments', treatmentRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/reports', reportRoutes);

// Fallback to frontend index for root/website access
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Start server after verifying WAMP MySQL connection
async function startServer() {
  const dbConnected = await testConnection();
  if (!dbConnected) {
    console.warn('WARNING: Database connection failed. The server will start but endpoints requiring MySQL will fail.');
    console.warn('Please make sure WAMP/MAMP MySQL is active and the "ayursmart" database is imported using "npm run seed".');
  }

  app.listen(PORT, () => {
    console.log(`===================================================`);
    console.log(`AyurSmart Server running at: http://localhost:${PORT}`);
    console.log(`Public Website: http://localhost:${PORT}`);
    console.log(`Doctor Dashboard: http://localhost:${PORT}/doctor.html`);
    console.log(`Medicine Maker Dashboard: http://localhost:${PORT}/maker.html`);
    console.log(`===================================================`);
  });
}

startServer();
