const Rental = require('../models/Rental');
const Review = require('../models/Review');
const User = require('../models/User');

async function getVehicleReviews(req, res, next) {
  try {
    const reviews = await Review.find({ vehicle: req.params.vehicleId })
      .populate('user', 'name')
      .sort({ createdAt: -1 });

    const count = reviews.length;
    const averageRating = count
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1))
      : 0;

    res.json({ averageRating, count, reviews });
  } catch (err) {
    next(err);
  }
}

async function createReview(req, res, next) {
  try {
    const { rental: rentalId, rating, comment } = req.body;

    const rental = await Rental.findById(rentalId);
    if (!rental) {
      return res.status(404).json({ message: 'Rental not found' });
    }

    if (rental.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'You can only review your own rentals.' });
    }

    if (rental.status === 'cancelled') {
      return res.status(400).json({ message: 'Cancelled rentals cannot be reviewed.' });
    }

    const existing = await Review.findOne({ rental: rental._id });
    if (existing) {
      return res.status(409).json({ message: 'You have already reviewed this rental.' });
    }

    const reviewer = await User.findById(req.user.id).select('name email');

    const review = await Review.create({
      user: req.user.id,
      userName: reviewer ? reviewer.name : '',
      userEmail: reviewer ? reviewer.email : '',
      vehicle: rental.vehicle,
      rental: rental._id,
      rating: Number(rating),
      comment: comment ? String(comment).trim() : undefined
    });

    const populated = await Review.findById(review._id).populate('user', 'name email');
    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getVehicleReviews,
  createReview
};
