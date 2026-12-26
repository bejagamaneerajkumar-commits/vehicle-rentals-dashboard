const express = require('express');
const { body, param, query } = require('express-validator');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const validate = require('../middleware/validate');
const maintenanceController = require('../controllers/maintenanceController');

const router = express.Router();

const MAINTENANCE_STATUSES = ['scheduled', 'in-progress', 'completed'];

router.use(auth, role('admin'));

router.get(
  '/',
  [
    query('vehicle').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid vehicle ID'),
    query('status').optional({ values: 'falsy' }).isIn(MAINTENANCE_STATUSES).withMessage('Invalid status filter')
  ],
  validate,
  maintenanceController.listMaintenance
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid maintenance ID')],
  validate,
  maintenanceController.getMaintenanceById
);

router.post(
  '/',
  [
    body('vehicle').isMongoId().withMessage('Valid vehicle ID is required'),
    body('description').trim().notEmpty().withMessage('Description is required').isLength({ max: 500 }),
    body('cost').optional().isFloat({ min: 0 }).withMessage('Cost must be a non-negative number'),
    body('serviceDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid serviceDate'),
    body('status').optional({ values: 'falsy' }).isIn(MAINTENANCE_STATUSES).withMessage('Invalid status')
  ],
  validate,
  maintenanceController.createMaintenance
);

router.put(
  '/:id',
  [
    param('id').isMongoId().withMessage('Invalid maintenance ID'),
    body('description').optional().trim().notEmpty().isLength({ max: 500 }).withMessage('Invalid description'),
    body('cost').optional().isFloat({ min: 0 }).withMessage('Cost must be a non-negative number'),
    body('serviceDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid serviceDate'),
    body('status').optional().isIn(MAINTENANCE_STATUSES).withMessage('Invalid status')
  ],
  validate,
  maintenanceController.updateMaintenance
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid maintenance ID')],
  validate,
  maintenanceController.deleteMaintenance
);

module.exports = router;
