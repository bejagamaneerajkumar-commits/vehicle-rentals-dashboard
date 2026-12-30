const express = require('express');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const reportController = require('../controllers/reportController');
const { checkRentalStatusFilter } = require('../middleware/validators');

const router = express.Router();

// Admin: download rentals report as CSV
router.get('/rentals.csv', auth, role('admin'), checkRentalStatusFilter, reportController.exportRentalsCsv);

module.exports = router;
