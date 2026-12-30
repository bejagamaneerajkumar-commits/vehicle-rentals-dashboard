const { body, param, query, validationResult } = require('express-validator');
const validate = require('./validate');
const { UPLOAD_DIRS, safeUnlink } = require('./upload');

const VEHICLE_TYPES = ['car', 'bike', 'scooter', 'van'];
const VEHICLE_CATEGORIES = ['hatchback', 'sedan', 'suv', 'muv', 'sports'];
const COMFORT_LEVELS = ['standard', 'premium', 'luxury'];
const FUEL_TYPES = ['petrol', 'diesel', 'electric', 'cng'];
const VEHICLE_STATUSES = ['available', 'maintenance', 'inactive'];
const SORT_OPTIONS = ['price', '-price', 'price_asc', 'price_desc', 'mileage', '-mileage', 'mileage_asc', 'mileage_desc'];
const RENTAL_STATUSES = ['pending', 'approved', 'active', 'completed', 'cancelled'];
const MAINTENANCE_STATUSES = ['scheduled', 'in-progress', 'completed'];

// Helper: delete uploaded damage photos if validation fails
function validateDamage(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  if (Array.isArray(req.files)) {
    for (const file of req.files) {
      safeUnlink(UPLOAD_DIRS.damages, file.path);
    }
  }
  const errors = result.array({ onlyFirstError: true }).map((e) => ({ field: e.path || e.param, message: e.msg }));
  return res.status(400).json({ message: errors[0].message, errors });
}

// Auth validators
const checkRegister = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }).withMessage('Name must be at most 100 characters'),
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').isString().isLength({ min: 6, max: 128 }).withMessage('Password must be between 6 and 128 characters'),
  validate
];

const checkLogin = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Password is required'),
  validate
];

const checkAdminSetup = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }).withMessage('Name must be at most 100 characters'),
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Admin password must be at least 8 characters'),
  validate
];

// User validators
const checkUserId = [param('id').isMongoId().withMessage('Invalid user ID'), validate];

const checkVerifyUser = [
  param('id').isMongoId().withMessage('Invalid user ID'),
  body('isVerified').optional().isBoolean().withMessage('isVerified must be a boolean'),
  body('status').optional().isIn(['approved', 'rejected', 'pending']).withMessage('Invalid licence status'),
  body('reason').optional().isString().trim().isLength({ max: 300 }).withMessage('Rejection reason must be at most 300 characters'),
  validate
];

// Vehicle validators
const checkVehicleId = [param('id').isMongoId().withMessage('Invalid vehicle ID'), validate];

const checkVehicleFilters = [
  query('type').optional({ values: 'falsy' }).isIn(VEHICLE_TYPES).withMessage('Invalid vehicle type'),
  query('category').optional({ values: 'falsy' }).isIn(VEHICLE_CATEGORIES).withMessage('Invalid category'),
  query('comfortLevel').optional({ values: 'falsy' }).isIn(COMFORT_LEVELS).withMessage('Invalid comfort level'),
  query('fuel').optional({ values: 'falsy' }).isIn(FUEL_TYPES).withMessage('Invalid fuel type'),
  query('status').optional({ values: 'falsy' }).isIn(VEHICLE_STATUSES).withMessage('Invalid vehicle status'),
  query('brand').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }).withMessage('Invalid brand filter'),
  query('minSeats').optional({ values: 'falsy' }).isInt({ min: 1, max: 50 }).withMessage('minSeats must be a positive integer'),
  query('minPrice').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('minPrice must be a non-negative number'),
  query('maxPrice').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('maxPrice must be a non-negative number'),
  query('sort').optional({ values: 'falsy' }).isIn(SORT_OPTIONS).withMessage('Invalid sort option'),
  validate
];

const checkCreateVehicle = [
  body('regNumber').trim().notEmpty().withMessage('Registration number is required').isLength({ max: 20 }),
  body('brand').trim().notEmpty().withMessage('Brand is required').isLength({ max: 60 }),
  body('model').trim().notEmpty().withMessage('Model is required').isLength({ max: 60 }),
  body('type').isIn(VEHICLE_TYPES).withMessage('Invalid vehicle type'),
  body('category').optional({ values: 'falsy' }).isIn(VEHICLE_CATEGORIES).withMessage('Invalid category'),
  body('comfortLevel').optional({ values: 'falsy' }).isIn(COMFORT_LEVELS).withMessage('Invalid comfort level'),
  body('fuel').isIn(FUEL_TYPES).withMessage('Invalid fuel type'),
  body('mileage').isFloat({ min: 0 }).withMessage('Mileage must be a non-negative number'),
  body('seats').isInt({ min: 1, max: 50 }).withMessage('Seats must be at least 1'),
  body('status').optional({ values: 'falsy' }).isIn(VEHICLE_STATUSES).withMessage('Invalid status'),
  validate
];

const checkUpdateVehicle = [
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
  body('status').optional().isIn(VEHICLE_STATUSES).withMessage('Invalid status'),
  validate
];

// Rental & report validators
const checkRentalId = [param('id').isMongoId().withMessage('Invalid rental ID'), validate];

const checkRentalStatusFilter = [
  query('status').optional({ values: 'falsy' }).isIn(RENTAL_STATUSES).withMessage('Invalid status filter'),
  validate
];

const checkCreateRental = [
  body('vehicle').isMongoId().withMessage('Valid vehicle ID is required'),
  body('startDate').isISO8601().withMessage('Valid startDate is required'),
  body('endDate').isISO8601().withMessage('Valid endDate is required'),
  validate
];

const checkUpdateRentalStatus = [
  param('id').isMongoId().withMessage('Invalid rental ID'),
  body('status').isIn(RENTAL_STATUSES).withMessage('Invalid rental status'),
  body('returnDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid returnDate'),
  validate
];

// Review validators
const checkReviewVehicleId = [param('vehicleId').isMongoId().withMessage('Invalid vehicle ID'), validate];

const checkCreateReview = [
  body('rental').isMongoId().withMessage('Valid rental ID is required'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('comment').optional().trim().isLength({ max: 500 }).withMessage('Comment must be at most 500 characters'),
  validate
];

// Maintenance validators
const checkMaintenanceId = [param('id').isMongoId().withMessage('Invalid maintenance ID'), validate];

const checkMaintenanceFilter = [
  query('vehicle').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid vehicle ID'),
  query('status').optional({ values: 'falsy' }).isIn(MAINTENANCE_STATUSES).withMessage('Invalid status filter'),
  validate
];

const checkCreateMaintenance = [
  body('vehicle').isMongoId().withMessage('Valid vehicle ID is required'),
  body('description').trim().notEmpty().withMessage('Description is required').isLength({ max: 500 }),
  body('cost').optional().isFloat({ min: 0 }).withMessage('Cost must be a non-negative number'),
  body('serviceDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid serviceDate'),
  body('status').optional({ values: 'falsy' }).isIn(MAINTENANCE_STATUSES).withMessage('Invalid status'),
  validate
];

const checkUpdateMaintenance = [
  param('id').isMongoId().withMessage('Invalid maintenance ID'),
  body('description').optional().trim().notEmpty().isLength({ max: 500 }).withMessage('Invalid description'),
  body('cost').optional().isFloat({ min: 0 }).withMessage('Cost must be a non-negative number'),
  body('serviceDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid serviceDate'),
  body('status').optional().isIn(MAINTENANCE_STATUSES).withMessage('Invalid status'),
  validate
];

// Damage validators
const checkDamageId = [param('id').isMongoId().withMessage('Invalid damage report ID'), validate];

const checkDamageFilter = [
  query('rental').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid rental ID'),
  validate
];

const checkDamagePhoto = [
  param('id').isMongoId().withMessage('Invalid damage report ID'),
  param('filename').matches(/^[a-f0-9]+\.(jpg|jpeg)$/i).withMessage('Invalid filename'),
  validate
];

const checkCreateDamage = [
  body('rental').isMongoId().withMessage('Valid rental ID is required'),
  body('description').trim().notEmpty().withMessage('Description is required').isLength({ max: 1000 }),
  body('fine').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('Fine must be a non-negative number'),
  validateDamage
];

const checkUpdateDamage = [
  param('id').isMongoId().withMessage('Invalid damage report ID'),
  body('description').optional().trim().notEmpty().isLength({ max: 1000 }).withMessage('Invalid description'),
  body('fine').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('Fine must be a non-negative number'),
  validateDamage
];

module.exports = {
  checkRegister,
  checkLogin,
  checkAdminSetup,
  checkUserId,
  checkVerifyUser,
  checkVehicleId,
  checkVehicleFilters,
  checkCreateVehicle,
  checkUpdateVehicle,
  checkRentalId,
  checkRentalStatusFilter,
  checkCreateRental,
  checkUpdateRentalStatus,
  checkReviewVehicleId,
  checkCreateReview,
  checkMaintenanceId,
  checkMaintenanceFilter,
  checkCreateMaintenance,
  checkUpdateMaintenance,
  checkDamageId,
  checkDamageFilter,
  checkDamagePhoto,
  checkCreateDamage,
  checkUpdateDamage
};
