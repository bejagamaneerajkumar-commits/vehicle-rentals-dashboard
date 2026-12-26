const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const Rental = require('../models/Rental');
const logger = require('../utils/logger');

const CSV_HEADERS = [
  'Rental ID',
  'Customer Name',
  'Customer Email',
  'Vehicle Reg Number',
  'Vehicle',
  'Type',
  'Category',
  'Comfort Level',
  'Start Date',
  'End Date',
  'Return Date',
  'Status',
  'Price Per Day',
  'Total Amount',
  'Late Fee',
  'Grand Total',
  'Created At'
];

function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDate(date) {
  if (!date) return '';
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function createRentalsCsvTransform() {
  let headerSent = false;

  return new Transform({
    writableObjectMode: true,
    transform(rental, encoding, callback) {
      try {
        if (!headerSent) {
          this.push(`${CSV_HEADERS.map(escapeCsvCell).join(',')}\n`);
          headerSent = true;
        }

        const user = rental.user || {};
        const vehicle = rental.vehicle || {};
        const totalAmount = Number(rental.totalAmount || 0);
        const lateFee = Number(rental.lateFee || 0);

        const row = [
          rental._id,
          user.name || '',
          user.email || '',
          vehicle.regNumber || '',
          `${vehicle.brand || ''} ${vehicle.model || ''}`.trim(),
          vehicle.type || '',
          vehicle.category || '',
          vehicle.comfortLevel || '',
          formatDate(rental.startDate),
          formatDate(rental.endDate),
          formatDate(rental.returnDate),
          rental.status || '',
          vehicle.pricePerDay !== undefined ? vehicle.pricePerDay : '',
          totalAmount,
          lateFee,
          totalAmount + lateFee,
          formatDate(rental.createdAt)
        ];

        this.push(`${row.map(escapeCsvCell).join(',')}\n`);
        callback();
      } catch (err) {
        callback(err);
      }
    },
    flush(callback) {
      if (!headerSent) {
        this.push(`${CSV_HEADERS.map(escapeCsvCell).join(',')}\n`);
      }
      callback();
    }
  });
}

async function exportRentalsCsv(req, res, next) {
  const filter = {};
  if (req.query.status) {
    filter.status = String(req.query.status);
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="rentals-report.csv"');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const cursor = Rental.find(filter)
    .populate('user', 'name email')
    .populate('vehicle', 'regNumber brand model type category comfortLevel pricePerDay')
    .sort({ createdAt: -1 })
    .cursor();

  const csvTransform = createRentalsCsvTransform();

  try {
    await pipeline(cursor, csvTransform, res);
  } catch (err) {
    // Client disconnecting mid-stream is benign
    if (err.code === 'ERR_STREAM_PREMATURE_CLOSE' || err.code === 'ECONNRESET') {
      return;
    }
    logger.error('Failed to stream rentals CSV report', err.message);
    if (!res.headersSent) {
      next(err);
    }
  }
}

module.exports = {
  exportRentalsCsv,
  escapeCsvCell,
  createRentalsCsvTransform
};
