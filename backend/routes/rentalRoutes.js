const express = require('express');
const { body, param, query } = require('express-validator');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const validate = require('../middleware/validate');
const rentalController = require('../controllers/rentalController');

const router = express.Router();

const RENTAL_STATUSES = ['pending', 'approved', 'active', 'completed', 'cancelled'];

// Customer: create a rental booking
router.post(
  '/',
  auth,
  role('customer'),
  [
    body('vehicle').isMongoId().withMessage('Valid vehicle ID is required'),
    body('startDate').isISO8601().withMessage('Valid startDate is required'),
    body('endDate').isISO8601().withMessage('Valid endDate is required')
  ],
  validate,
  rentalController.createRental
);

// Customer: view own rentals (declared before /:id routes)
router.get('/my', auth, role('customer'), rentalController.getMyRentals);

// Admin: view all rentals
router.get(
  '/',
  auth,
  role('admin'),
  [query('status').optional({ values: 'falsy' }).isIn(RENTAL_STATUSES).withMessage('Invalid status filter')],
  validate,
  rentalController.getAllRentals
);

// Owner or admin: download invoice for a rental
router.get(
  '/:id/invoice',
  auth,
  [param('id').isMongoId().withMessage('Invalid rental ID')],
  validate,
  rentalController.downloadInvoice
);

// Customer: cancel own pending or approved rental
router.put(
  '/:id/cancel',
  auth,
  role('customer'),
  [param('id').isMongoId().withMessage('Invalid rental ID')],
  validate,
  rentalController.cancelRental
);

// Admin: advance rental status
router.put(
  '/:id/status',
  auth,
  role('admin'),
  [
    param('id').isMongoId().withMessage('Invalid rental ID'),
    body('status').isIn(RENTAL_STATUSES).withMessage('Invalid rental status'),
    body('returnDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid returnDate')
  ],
  validate,
  rentalController.updateRentalStatus
);

module.exports = router;
