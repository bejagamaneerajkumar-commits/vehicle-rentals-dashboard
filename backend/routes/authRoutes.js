const express = require('express');
const auth = require('../middleware/auth');
const authController = require('../controllers/authController');
const { checkRegister, checkLogin, checkAdminSetup } = require('../middleware/validators');

const router = express.Router();

// Register a new customer
router.post('/register', checkRegister, authController.register);

// Login (customer or admin)
router.post('/login', checkLogin, authController.login);

// Get logged-in user profile
router.get('/me', auth, authController.getMe);

// Check if first admin exists
router.get('/admin/status', authController.getAdminStatus);

// Create first admin account (locks after first admin is created)
router.post('/admin/setup', checkAdminSetup, authController.setupFirstAdmin);

module.exports = router;
