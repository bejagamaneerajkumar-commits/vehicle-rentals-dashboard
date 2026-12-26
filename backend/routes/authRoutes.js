const express = require('express');
const { body } = require('express-validator');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const authController = require('../controllers/authController');

const router = express.Router();

router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }).withMessage('Name must be at most 100 characters'),
    body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
    body('password').isString().isLength({ min: 6, max: 128 }).withMessage('Password must be between 6 and 128 characters')
  ],
  validate,
  authController.register
);

router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
    body('password').isString().notEmpty().withMessage('Password is required')
  ],
  validate,
  authController.login
);

router.get('/me', auth, authController.getMe);

// Check whether an initial admin account exists yet
router.get('/admin/status', authController.getAdminStatus);

// One-time bootstrap endpoint to create the first admin account (locks once an admin exists)
router.post(
  '/admin/setup',
  [
    body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }).withMessage('Name must be at most 100 characters'),
    body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
    body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Admin password must be at least 8 characters')
  ],
  validate,
  authController.setupFirstAdmin
);

module.exports = router;
