const express = require('express');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const rentalController = require('../controllers/rentalController');
const {
  checkRentalId,
  checkRentalStatusFilter,
  checkCreateRental,
  checkUpdateRentalStatus
} = require('../middleware/validators');

const router = express.Router();

// Customer routes
router.post('/', auth, role('customer'), checkCreateRental, rentalController.createRental);
router.get('/my', auth, role('customer'), rentalController.getMyRentals);
router.put('/:id/cancel', auth, role('customer'), checkRentalId, rentalController.cancelRental);

// Owner or Admin: download invoice
router.get('/:id/invoice', auth, checkRentalId, rentalController.downloadInvoice);

// Admin routes
router.get('/', auth, role('admin'), checkRentalStatusFilter, rentalController.getAllRentals);
router.put('/:id/status', auth, role('admin'), checkUpdateRentalStatus, rentalController.updateRentalStatus);

module.exports = router;
