const express = require('express');
const { query } = require('express-validator');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const validate = require('../middleware/validate');
const reportController = require('../controllers/reportController');

const router = express.Router();

const RENTAL_STATUSES = ['pending', 'approved', 'active', 'completed', 'cancelled'];

// Admin: stream rentals report as CSV
router.get(
  '/rentals.csv',
  auth,
  role('admin'),
  [query('status').optional({ values: 'falsy' }).isIn(RENTAL_STATUSES).withMessage('Invalid status filter')],
  validate,
  reportController.exportRentalsCsv
);

module.exports = router;
