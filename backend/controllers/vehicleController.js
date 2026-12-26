const path = require('path');
const Vehicle = require('../models/Vehicle');
const Rental = require('../models/Rental');
const { UPLOAD_DIRS, safeUnlink } = require('../middleware/upload');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickVehicleFields(body) {
  const allowed = [
    'regNumber', 'brand', 'model', 'type', 'category',
    'comfortLevel', 'fuel', 'mileage', 'seats', 'status'
  ];
  const data = {};
  for (const key of allowed) {
    if (body[key] !== undefined && body[key] !== '') {
      data[key] = body[key];
    }
  }
  return data;
}

const SORT_MAP = {
  price: { pricePerDay: 1 },
  price_asc: { pricePerDay: 1 },
  '-price': { pricePerDay: -1 },
  price_desc: { pricePerDay: -1 },
  mileage: { mileage: 1 },
  mileage_asc: { mileage: 1 },
  '-mileage': { mileage: -1 },
  mileage_desc: { mileage: -1 }
};

async function listVehicles(req, res, next) {
  try {
    const filter = {};
    const {
      type, category, comfortLevel, fuel, brand, status,
      minSeats, minPrice, maxPrice, sort
    } = req.query;

    if (type) filter.type = String(type);
    if (category) filter.category = String(category);
    if (comfortLevel) filter.comfortLevel = String(comfortLevel);
    if (fuel) filter.fuel = String(fuel);
    if (status) filter.status = String(status);
    if (brand) {
      filter.brand = { $regex: escapeRegex(String(brand).trim()), $options: 'i' };
    }
    if (minSeats !== undefined && minSeats !== '') {
      filter.seats = { $gte: Number(minSeats) };
    }
    if ((minPrice !== undefined && minPrice !== '') || (maxPrice !== undefined && maxPrice !== '')) {
      filter.pricePerDay = {};
      if (minPrice !== undefined && minPrice !== '') filter.pricePerDay.$gte = Number(minPrice);
      if (maxPrice !== undefined && maxPrice !== '') filter.pricePerDay.$lte = Number(maxPrice);
    }

    const sortSpec = SORT_MAP[sort] || { createdAt: -1 };
    const vehicles = await Vehicle.find(filter).sort(sortSpec);
    res.json(vehicles);
  } catch (err) {
    next(err);
  }
}

async function getVehicleById(req, res, next) {
  try {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }
    res.json(vehicle);
  } catch (err) {
    next(err);
  }
}

async function createVehicle(req, res, next) {
  try {
    const data = pickVehicleFields(req.body);
    const vehicle = new Vehicle(data);
    await vehicle.save();
    res.status(201).json(vehicle);
  } catch (err) {
    next(err);
  }
}

async function updateVehicle(req, res, next) {
  try {
    // Always use findById, set, save so the pre('validate') hook recalculates pricePerDay
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }

    const data = pickVehicleFields(req.body);
    vehicle.set(data);
    if (vehicle.type !== 'car' && req.body.category === '') {
      vehicle.category = undefined;
    }
    await vehicle.save();

    res.json(vehicle);
  } catch (err) {
    next(err);
  }
}

async function deleteVehicle(req, res, next) {
  try {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }

    const activeRental = await Rental.findOne({
      vehicle: vehicle._id,
      status: { $in: ['pending', 'approved', 'active'] }
    });
    if (activeRental) {
      return res.status(409).json({
        message: 'Cannot delete a vehicle with pending, approved, or active rentals.'
      });
    }

    if (vehicle.image && vehicle.image.startsWith('/uploads/vehicles/')) {
      const oldPath = path.join(UPLOAD_DIRS.vehicles, path.basename(vehicle.image));
      safeUnlink(UPLOAD_DIRS.vehicles, oldPath);
    }

    await vehicle.deleteOne();
    res.json({ message: 'Vehicle deleted successfully' });
  } catch (err) {
    next(err);
  }
}

async function uploadVehicleImage(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a JPG/JPEG image file.' });
    }

    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
      safeUnlink(UPLOAD_DIRS.vehicles, req.file.path);
      return res.status(404).json({ message: 'Vehicle not found' });
    }

    if (vehicle.image && vehicle.image.startsWith('/uploads/vehicles/')) {
      const oldPath = path.join(UPLOAD_DIRS.vehicles, path.basename(vehicle.image));
      safeUnlink(UPLOAD_DIRS.vehicles, oldPath);
    }

    vehicle.image = `/uploads/vehicles/${req.file.filename}`;
    await vehicle.save();

    res.json({
      message: 'Vehicle image uploaded successfully.',
      vehicle
    });
  } catch (err) {
    if (req.file) {
      safeUnlink(UPLOAD_DIRS.vehicles, req.file.path);
    }
    next(err);
  }
}

module.exports = {
  listVehicles,
  getVehicleById,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  uploadVehicleImage
};
