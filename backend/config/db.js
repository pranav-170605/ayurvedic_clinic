const mysql = require('mysql2/promise');
require('dotenv').config();

// Create connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS !== undefined ? process.env.DB_PASS : '',
  database: process.env.DB_NAME || 'ayursmart',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Test connection helper
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('Successfully connected to MySQL database on WAMP server.');
    connection.release();
    return true;
  } catch (error) {
    console.error('Database connection failed. Ensure WAMP/MySQL server is running:');
    console.error(error.message);
    return false;
  }
}

module.exports = {
  pool,
  testConnection
};
