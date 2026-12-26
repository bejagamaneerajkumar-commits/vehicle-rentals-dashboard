const express = require('express');
const { body, param } = require('express-validator');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const validate = require('../middleware/validate');
const reviewController = require('../controllers/reviewController');

const router = express.Router();

// Public: list reviews for a vehicle
router.get(
  '/vehicle/:vehicleId',
  [param('vehicleId').isMongoId().withMessage('Invalid vehicle ID')],
  validate,
  reviewController.getVehicleReviews
);

// Customer: create a review for own completed rental
router.post(
  '/',
  auth,
  role('customer'),
  [
    body('rental').isMongoId().withMessage('Valid rental ID is required'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('comment').optional().trim().isLength({ max: 500 }).withMessage('Comment must be at most 500 characters')
  ],
  validate,
  reviewController.createReview
);

module.exports = router;
