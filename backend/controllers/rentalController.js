const Rental = require('../models/Rental');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const DamageReport = require('../models/DamageReport');
const Review = require('../models/Review');

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const ALLOWED_TRANSITIONS = {
  pending: ['approved', 'cancelled'],
  approved: ['active', 'cancelled'],
  active: ['completed'],
  completed: [],
  cancelled: []
};

function calculateDays(startDate, endDate) {
  const diffMs = endDate.getTime() - startDate.getTime();
  return Math.max(1, Math.ceil(diffMs / MS_PER_DAY));
}

function calculateLateFee(endDate, returnDate, pricePerDay) {
  if (!returnDate || returnDate <= endDate) return 0;
  const lateDays = Math.ceil((returnDate.getTime() - endDate.getTime()) / MS_PER_DAY);
  return Math.round(lateDays * pricePerDay * 1.5);
}

async function createRental(req, res, next) {
  try {
    const { vehicle: vehicleId, startDate, endDate } = req.body;
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ message: 'Valid startDate and endDate are required.' });
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (start < startOfToday) {
      return res.status(400).json({ message: 'Start date cannot be in the past.' });
    }
    if (end <= start) {
      return res.status(400).json({ message: 'End date must be after start date.' });
    }

    // Check customer account and driving licence verification
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!user.isVerified) {
      return res.status(403).json({
        message: 'Your driving licence must be verified by an admin before booking.'
      });
    }

    // Check vehicle exists and is available
    const vehicle = await Vehicle.findById(vehicleId);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }
    if (vehicle.status !== 'available') {
      return res.status(409).json({ message: 'This vehicle is currently unavailable for booking.' });
    }

    // Block overlapping bookings for the same vehicle
    const overlap = await Rental.findOne({
      vehicle: vehicle._id,
      status: { $in: ['pending', 'approved', 'active'] },
      startDate: { $lt: end },
      endDate: { $gt: start }
    });
    if (overlap) {
      return res.status(409).json({
        message: 'This vehicle is already booked for the selected dates.'
      });
    }

    // Atomic version check prevents two users booking the same slot at the same moment
    const lockedVehicle = await Vehicle.findOneAndUpdate(
      { _id: vehicle._id, bookingVersion: vehicle.bookingVersion },
      { $inc: { bookingVersion: 1 } },
      { new: true }
    );
    if (!lockedVehicle) {
      return res.status(409).json({
        message: 'Concurrent booking conflict detected. Please try again.'
      });
    }

    const days = calculateDays(start, end);
    const totalAmount = days * vehicle.pricePerDay;

    const rental = await Rental.create({
      user: user._id,
      vehicle: vehicle._id,
      startDate: start,
      endDate: end,
      totalAmount,
      lateFee: 0,
      status: 'pending'
    });

    const populated = await Rental.findById(rental._id)
      .populate('vehicle')
      .populate('user', 'name email isVerified');

    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
}

async function getMyRentals(req, res, next) {
  try {
    const rentals = await Rental.find({ user: req.user.id })
      .populate('vehicle')
      .sort({ createdAt: -1 });

    const rentalIds = rentals.map((r) => r._id);
    const reviews = rentalIds.length
      ? await Review.find({ rental: { $in: rentalIds } }).select('rental rating')
      : [];
    const reviewMap = new Map(reviews.map((rev) => [rev.rental.toString(), rev.rating]));

    const enriched = rentals.map((r) => {
      const obj = r.toObject();
      const rating = reviewMap.get(r._id.toString());
      obj.hasReview = rating !== undefined;
      obj.reviewRating = rating !== undefined ? rating : null;
      return obj;
    });

    res.json(enriched);
  } catch (err) {
    next(err);
  }
}

async function getAllRentals(req, res, next) {
  try {
    const filter = {};
    if (req.query.status) {
      filter.status = String(req.query.status);
    }
    const rentals = await Rental.find(filter)
      .populate('user', 'name email isVerified role')
      .populate('vehicle')
      .sort({ createdAt: -1 });
    res.json(rentals);
  } catch (err) {
    next(err);
  }
}

async function cancelRental(req, res, next) {
  try {
    const rental = await Rental.findById(req.params.id);
    if (!rental) {
      return res.status(404).json({ message: 'Rental not found' });
    }

    if (rental.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (!['pending', 'approved'].includes(rental.status)) {
      return res.status(400).json({
        message: 'Only pending or approved rentals can be cancelled.'
      });
    }

    rental.status = 'cancelled';
    await rental.save();

    const populated = await Rental.findById(rental._id).populate('vehicle');
    res.json({ message: 'Rental cancelled successfully.', rental: populated });
  } catch (err) {
    next(err);
  }
}

async function updateRentalStatus(req, res, next) {
  try {
    const { status, returnDate } = req.body;
    const rental = await Rental.findById(req.params.id).populate('vehicle');
    if (!rental) {
      return res.status(404).json({ message: 'Rental not found' });
    }

    const allowedNext = ALLOWED_TRANSITIONS[rental.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Invalid status transition from '${rental.status}' to '${status}'.`
      });
    }

    rental.status = status;

    if (status === 'completed') {
      const actualReturn = returnDate ? new Date(returnDate) : new Date();
      if (Number.isNaN(actualReturn.getTime())) {
        return res.status(400).json({ message: 'Invalid returnDate.' });
      }
      rental.returnDate = actualReturn;
      const pricePerDay = rental.vehicle ? rental.vehicle.pricePerDay : 0;
      rental.lateFee = calculateLateFee(rental.endDate, actualReturn, pricePerDay);
    }

    await rental.save();

    const updated = await Rental.findById(rental._id)
      .populate('user', 'name email isVerified')
      .populate('vehicle');

    res.json({ message: `Rental status updated to '${status}'.`, rental: updated });
  } catch (err) {
    next(err);
  }
}

async function downloadInvoice(req, res, next) {
  try {
    const rental = await Rental.findById(req.params.id)
      .populate('user', 'name email')
      .populate('vehicle', 'regNumber brand model type category comfortLevel fuel pricePerDay');

    if (!rental) {
      return res.status(404).json({ message: 'Rental not found' });
    }

    const ownerId = rental.user ? rental.user._id.toString() : '';
    const isAdmin = req.user.role === 'admin';
    const isOwner = ownerId === req.user.id;
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const damages = await DamageReport.find({ rental: rental._id }).sort({ createdAt: 1 });
    const damageTotal = damages.reduce((sum, d) => sum + Number(d.fine || 0), 0);

    const days = calculateDays(rental.startDate, rental.endDate);
    const baseTotal = Number(rental.totalAmount || 0);
    const lateFee = Number(rental.lateFee || 0);
    const grandTotal = baseTotal + lateFee + damageTotal;

    const fmtDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : 'N/A');
    const vehicle = rental.vehicle || {};
    const user = rental.user || {};

    const lines = [
      '========================================',
      '       VEHICLE RENTAL INVOICE',
      '========================================',
      `Invoice / Rental ID : ${rental._id}`,
      `Generated On        : ${new Date().toISOString().slice(0, 10)}`,
      `Status              : ${String(rental.status || '').toUpperCase()}`,
      '',
      'CUSTOMER DETAILS',
      '----------------------------------------',
      `Name                : ${user.name || 'N/A'}`,
      `Email               : ${user.email || 'N/A'}`,
      '',
      'VEHICLE DETAILS',
      '----------------------------------------',
      `Vehicle             : ${vehicle.brand || ''} ${vehicle.model || ''}`.trim() || 'N/A',
      `Registration No.    : ${vehicle.regNumber || 'N/A'}`,
      `Type / Category     : ${vehicle.type || 'N/A'}${vehicle.category ? ` / ${vehicle.category}` : ''}`,
      `Comfort Level       : ${vehicle.comfortLevel || 'N/A'}`,
      `Fuel                : ${vehicle.fuel || 'N/A'}`,
      `Rate Per Day        : INR ${vehicle.pricePerDay ?? 0}`,
      '',
      'RENTAL PERIOD',
      '----------------------------------------',
      `Start Date          : ${fmtDate(rental.startDate)}`,
      `End Date            : ${fmtDate(rental.endDate)}`,
      `Return Date         : ${fmtDate(rental.returnDate)}`,
      `Billed Days         : ${days}`,
      '',
      'CHARGES SUMMARY',
      '----------------------------------------',
      `Rental Charge       : INR ${baseTotal}`,
      `Late Fee (1.5x/day) : INR ${lateFee}`
    ];

    if (damages.length > 0) {
      lines.push(`Damage Fines        : INR ${damageTotal}`);
      for (const dmg of damages) {
        lines.push(`  - ${dmg.description} (INR ${dmg.fine || 0})`);
      }
    }

    lines.push(
      '----------------------------------------',
      `GRAND TOTAL         : INR ${grandTotal}`,
      '========================================'
    );

    const filename = `invoice-${rental._id}.txt`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(`${lines.join('\n')}\n`);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createRental,
  getMyRentals,
  getAllRentals,
  cancelRental,
  updateRentalStatus,
  downloadInvoice,
  calculateDays,
  calculateLateFee
};
