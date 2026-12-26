const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { LOG_DIR } = require('./logger');

const LOG_FILE_PATTERN = /^app-(\d{4}-\d{2}-\d{2})\.log$/;

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

async function compressOldLogs(options = {}) {
  const { logDir = LOG_DIR, referenceDate = getTodayDateString() } = options;
  const baseDir = path.resolve(logDir);

  if (!fs.existsSync(baseDir)) {
    return [];
  }

  const entries = fs.readdirSync(baseDir);
  const compressed = [];

  for (const name of entries) {
    const match = name.match(LOG_FILE_PATTERN);
    if (!match) continue;

    const fileDate = match[1];
    // Keep today's active log uncompressed; gzip all older daily logs
    if (fileDate >= referenceDate) continue;

    const srcPath = path.resolve(baseDir, name);
    const destPath = path.resolve(baseDir, `${name}.gz`);

    if (
      !srcPath.startsWith(baseDir + path.sep) ||
      !destPath.startsWith(baseDir + path.sep)
    ) {
      continue;
    }

    if (fs.existsSync(destPath)) {
      continue;
    }

    const tempDestPath = `${destPath}.tmp`;
    try {
      await pipeline(
        fs.createReadStream(srcPath),
        zlib.createGzip({ level: zlib.constants.Z_BEST_COMPRESSION }),
        fs.createWriteStream(tempDestPath)
      );
      fs.renameSync(tempDestPath, destPath);
      fs.unlinkSync(srcPath);
      compressed.push(path.basename(destPath));
    } catch (err) {
      if (fs.existsSync(tempDestPath)) {
        try { fs.unlinkSync(tempDestPath); } catch { /* ignore */ }
      }
      throw err;
    }
  }

  return compressed;
}

if (require.main === module) {
  compressOldLogs()
    .then((files) => {
      console.log(files.length ? `Compressed logs: ${files.join(', ')}` : 'No old logs to compress.');
    })
    .catch((err) => {
      console.error('Log compression failed:', err.message);
      process.exit(1);
    });
}

module.exports = { compressOldLogs };
