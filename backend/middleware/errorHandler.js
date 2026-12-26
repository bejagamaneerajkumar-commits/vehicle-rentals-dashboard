const multer = require('multer');
const logger = require('../utils/logger');

// Centralized Express error-handling middleware
module.exports = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error';

  if (err instanceof multer.MulterError) {
    status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') message = 'File is too large. Maximum allowed size is 2 MB.';
    else if (err.code === 'LIMIT_FILE_COUNT') message = 'Too many files uploaded.';
    else if (err.code === 'LIMIT_UNEXPECTED_FILE') message = `Unexpected file field: ${err.field}`;
  } else if (err.name === 'ValidationError') {
    status = 400;
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    message = messages.length ? messages.join(', ') : 'Validation failed';
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path || 'ID'} format`;
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'field';
    message = `Duplicate value for ${field}`;
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Please log in';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON payload';
  }

  // Never leak internal stack traces on server errors
  if (status >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${status}: ${err.stack || err.message}`);
    message = 'Internal server error';
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${status}: ${message}`);
  }

  res.status(status).json({ message });
};
