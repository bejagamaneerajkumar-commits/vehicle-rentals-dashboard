const express = require('express');
const { body, param, query } = require('express-validator');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const validate = require('../middleware/validate');
const { uploadVehicleImage } = require('../middleware/upload');
const vehicleController = require('../controllers/vehicleController');

const router = express.Router();

const VEHICLE_TYPES = ['car', 'bike', 'scooter', 'van'];
const VEHICLE_CATEGORIES = ['hatchback', 'sedan', 'suv', 'muv', 'sports'];
const COMFORT_LEVELS = ['standard', 'premium', 'luxury'];
const FUEL_TYPES = ['petrol', 'diesel', 'electric', 'cng'];
const VEHICLE_STATUSES = ['available', 'maintenance', 'inactive'];
const SORT_OPTIONS = ['price', '-price', 'price_asc', 'price_desc', 'mileage', '-mileage', 'mileage_asc', 'mileage_desc'];

// Public: list vehicles with validated filters and sorting
router.get(
  '/',
  [
    query('type').optional({ values: 'falsy' }).isIn(VEHICLE_TYPES).withMessage('Invalid vehicle type'),
    query('category').optional({ values: 'falsy' }).isIn(VEHICLE_CATEGORIES).withMessage('Invalid category'),
    query('comfortLevel').optional({ values: 'falsy' }).isIn(COMFORT_LEVELS).withMessage('Invalid comfort level'),
    query('fuel').optional({ values: 'falsy' }).isIn(FUEL_TYPES).withMessage('Invalid fuel type'),
    query('status').optional({ values: 'falsy' }).isIn(VEHICLE_STATUSES).withMessage('Invalid vehicle status'),
    query('brand').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }).withMessage('Invalid brand filter'),
    query('minSeats').optional({ values: 'falsy' }).isInt({ min: 1, max: 50 }).withMessage('minSeats must be a positive integer'),
    query('minPrice').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('minPrice must be a non-negative number'),
    query('maxPrice').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('maxPrice must be a non-negative number'),
    query('sort').optional({ values: 'falsy' }).isIn(SORT_OPTIONS).withMessage('Invalid sort option')
  ],
  validate,
  vehicleController.listVehicles
);

// Public: get vehicle details
router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid vehicle ID')],
  validate,
  vehicleController.getVehicleById
);

// Admin: create vehicle
router.post(
  '/',
  auth,
  role('admin'),
  [
    body('regNumber').trim().notEmpty().withMessage('Registration number is required').isLength({ max: 20 }),
    body('brand').trim().notEmpty().withMessage('Brand is required').isLength({ max: 60 }),
    body('model').trim().notEmpty().withMessage('Model is required').isLength({ max: 60 }),
    body('type').isIn(VEHICLE_TYPES).withMessage('Invalid vehicle type'),
    body('category').optional({ values: 'falsy' }).isIn(VEHICLE_CATEGORIES).withMessage('Invalid category'),
    body('comfortLevel').optional({ values: 'falsy' }).isIn(COMFORT_LEVELS).withMessage('Invalid comfort level'),
    body('fuel').isIn(FUEL_TYPES).withMessage('Invalid fuel type'),
    body('mileage').isFloat({ min: 0 }).withMessage('Mileage must be a non-negative number'),
    body('seats').isInt({ min: 1, max: 50 }).withMessage('Seats must be at least 1'),
    body('status').optional({ values: 'falsy' }).isIn(VEHICLE_STATUSES).withMessage('Invalid status')
  ],
  validate,
  vehicleController.createVehicle
);

// Admin: update vehicle (PUT only, never PATCH)
router.put(
  '/:id',
  auth,
  role('admin'),
  [
    param('id').isMongoId().withMessage('Invalid vehicle ID'),
    body('regNumber').optional().trim().notEmpty().isLength({ max: 20 }).withMessage('Invalid registration number'),
    body('brand').optional().trim().notEmpty().isLength({ max: 60 }).withMessage('Invalid brand'),
    body('model').optional().trim().notEmpty().isLength({ max: 60 }).withMessage('Invalid model'),
    body('type').optional().isIn(VEHICLE_TYPES).withMessage('Invalid vehicle type'),
    body('category').optional({ values: 'falsy' }).isIn(VEHICLE_CATEGORIES).withMessage('Invalid category'),
    body('comfortLevel').optional().isIn(COMFORT_LEVELS).withMessage('Invalid comfort level'),
    body('fuel').optional().isIn(FUEL_TYPES).withMessage('Invalid fuel type'),
    body('mileage').optional().isFloat({ min: 0 }).withMessage('Mileage must be a non-negative number'),
    body('seats').optional().isInt({ min: 1, max: 50 }).withMessage('Seats must be at least 1'),
    body('status').optional().isIn(VEHICLE_STATUSES).withMessage('Invalid status')
  ],
  validate,
  vehicleController.updateVehicle
);

// Admin: delete vehicle
router.delete(
  '/:id',
  auth,
  role('admin'),
  [param('id').isMongoId().withMessage('Invalid vehicle ID')],
  validate,
  vehicleController.deleteVehicle
);

// Admin: upload vehicle image (JPG/JPEG, max 2 MB)
router.post(
  '/:id/image',
  auth,
  role('admin'),
  [param('id').isMongoId().withMessage('Invalid vehicle ID')],
  validate,
  uploadVehicleImage,
  vehicleController.uploadVehicleImage
);

module.exports = router;
