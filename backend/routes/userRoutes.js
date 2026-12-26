const express = require('express');
const { body, param } = require('express-validator');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const validate = require('../middleware/validate');
const { uploadLicence } = require('../middleware/upload');
const userController = require('../controllers/userController');

const router = express.Router();

// Admin: list all users
router.get('/', auth, role('admin'), userController.listUsers);

// Customer: upload driving licence (PDF or JPG/JPEG, max 2 MB)
router.post('/licence', auth, role('customer'), uploadLicence, userController.uploadLicence);

// Admin: verify, revoke, or reject user licence
router.put(
  '/:id/verify',
  auth,
  role('admin'),
  [
    param('id').isMongoId().withMessage('Invalid user ID'),
    body('isVerified').optional().isBoolean().withMessage('isVerified must be a boolean'),
    body('status').optional().isIn(['approved', 'rejected', 'pending']).withMessage('Invalid licence status'),
    body('reason').optional().isString().trim().isLength({ max: 300 }).withMessage('Rejection reason must be at most 300 characters')
  ],
  validate,
  userController.verifyUser
);

// Owner or admin: view protected driving licence file
router.get(
  '/:id/licence',
  auth,
  [param('id').isMongoId().withMessage('Invalid user ID')],
  validate,
  userController.getLicence
);

module.exports = router;
