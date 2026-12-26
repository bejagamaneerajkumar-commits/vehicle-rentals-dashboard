const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const rootEnvPath = path.resolve(__dirname, '..', '.env');
const backendEnvPath = path.join(__dirname, '.env');
dotenv.config({ path: fs.existsSync(backendEnvPath) ? backendEnvPath : rootEnvPath });

const express = require('express');
const connectDB = require('./config/db');
const logger = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const rentalRoutes = require('./routes/rentalRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const maintenanceRoutes = require('./routes/maintenanceRoutes');
const damageRoutes = require('./routes/damageRoutes');
const reportRoutes = require('./routes/reportRoutes');
const { compressOldLogs } = require('./utils/compressLogs');

const app = express();
let dbConnected = false;

// Ensure required runtime directories exist
const requiredDirs = [
  'uploads/vehicles',
  'uploads/licences',
  'uploads/damages',
  'logs'
];
for (const dir of requiredDirs) {
  fs.mkdirSync(path.join(__dirname, dir), { recursive: true });
}

// Parse JSON and URL-encoded bodies
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Disable X-Powered-By header
app.disable('x-powered-by');

// Log incoming HTTP requests
app.use(logger.requestLogger);

// Public static assets: frontend and vehicle images ONLY.
// backend/uploads/licences and backend/uploads/damages are intentionally NEVER served publicly.
app.use(express.static(path.resolve(__dirname, '..', 'frontend')));
app.use('/uploads/vehicles', express.static(path.resolve(__dirname, 'uploads', 'vehicles')));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'vehicle-rental-api',
    database: dbConnected ? 'connected' : 'not_configured'
  });
});

// Return a clear 503 JSON response when MongoDB Atlas is not configured yet
app.use('/api', (req, res, next) => {
  if (!dbConnected) {
    return res.status(503).json({
      message: 'MongoDB Atlas is not connected yet. Add MONGO_URI and JWT_SECRET in Settings → Secrets (or your local .env) and restart to enable live data and login.'
    });
  }
  next();
});

// Modular API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/rentals', rentalRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/damages', damageRoutes);
app.use('/api/reports', reportRoutes);

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API route not found' });
});

// Centralized error handler
app.use(errorHandler);

const isDevFlag = process.argv.includes('--dev');
const PORT = isDevFlag ? 3000 : (Number(process.env.PORT) || 5000);

async function startServer() {
  if (!process.env.JWT_SECRET) {
    console.warn('Warning: JWT_SECRET is not set in environment variables. Authentication routes will require it.');
  }

  if (!process.env.MONGO_URI) {
    logger.warn('MONGO_URI is not set. Serving frontend preview; /api/* routes will return 503 until MongoDB Atlas is configured.');
  } else {
    try {
      const conn = await connectDB();
      dbConnected = true;
      logger.info(`MongoDB Atlas connected (db: ${conn.connection.name})`);
    } catch (err) {
      logger.error('MongoDB connection failed:', err.message);
      if (!isDevFlag) {
        process.exit(1);
      }
    }

    if (dbConnected) {
      compressOldLogs()
        .then((files) => {
          if (files.length) {
            logger.info(`Compressed old log files: ${files.join(', ')}`);
          }
        })
        .catch((err) => {
          logger.warn('Old log compression skipped:', err.message);
        });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = app;
