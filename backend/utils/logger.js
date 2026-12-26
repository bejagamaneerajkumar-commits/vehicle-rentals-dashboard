const fs = require('fs');
const path = require('path');

const LOG_DIR = path.resolve(__dirname, '..', 'logs');
fs.mkdirSync(LOG_DIR, { recursive: true });

function getLogFilePath(date = new Date()) {
  const day = date.toISOString().slice(0, 10); // YYYY-MM-DD
  return path.join(LOG_DIR, `app-${day}.log`);
}

function sanitize(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ');
}

function writeLog(level, message, meta) {
  const timestamp = new Date().toISOString();
  const metaText = meta !== undefined ? ` ${sanitize(typeof meta === 'string' ? meta : JSON.stringify(meta))}` : '';
  const line = `[${timestamp}] [${level.toUpperCase()}] ${sanitize(message)}${metaText}\n`;

  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFile(getLogFilePath(), line, (err) => {
    if (err) {
      console.error('Failed to write log file:', err.message);
    }
  });

  if (level === 'error') {
    console.error(line.trim());
  } else if (level === 'warn') {
    console.warn(line.trim());
  } else {
    console.log(line.trim());
  }
}

function requestLogger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    writeLog('info', `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });
  next();
}

module.exports = {
  LOG_DIR,
  getLogFilePath,
  info: (msg, meta) => writeLog('info', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  error: (msg, meta) => writeLog('error', msg, meta),
  requestLogger
};
