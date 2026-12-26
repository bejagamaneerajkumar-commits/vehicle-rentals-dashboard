const mongoose = require('mongoose');

const DEFAULT_DB_NAME = 'vehicleRentalDB';

function uriHasDatabaseName(uri) {
  // Match mongodb:// or mongodb+srv:// followed by host and a non-empty path before ?
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
  return Boolean(match && match[1].trim());
}

async function connectDB() {
  const uri = process.env.MONGO_URI;

  if (!uri) {
    throw new Error('MONGO_URI is not set in environment variables (.env).');
  }

  const options = uriHasDatabaseName(uri) ? {} : { dbName: DEFAULT_DB_NAME };

  try {
    const conn = await mongoose.connect(uri, options);
    console.log(`MongoDB connected: ${conn.connection.host} (db: ${conn.connection.name})`);
    return conn;
  } catch (err) {
    console.error('MongoDB connection error:', err.message);
    throw err;
  }
}

module.exports = connectDB;
