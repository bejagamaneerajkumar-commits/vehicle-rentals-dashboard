const express = require('express');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const reviewController = require('../controllers/reviewController');
const { checkReviewVehicleId, checkCreateReview } = require('../middleware/validators');

const router = express.Router();

// Public: list reviews for a vehicle
router.get('/vehicle/:vehicleId', checkReviewVehicleId, reviewController.getVehicleReviews);

// Customer: submit a review for own non-cancelled rental
router.post('/', auth, role('customer'), checkCreateReview, reviewController.createReview);

module.exports = router;
