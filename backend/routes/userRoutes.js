const express = require('express');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const { uploadLicence } = require('../middleware/upload');
const userController = require('../controllers/userController');
const { checkUserId, checkVerifyUser } = require('../middleware/validators');

const router = express.Router();

// Admin: list all users
router.get('/', auth, role('admin'), userController.listUsers);

// Customer: upload driving licence file
router.post('/licence', auth, role('customer'), uploadLicence, userController.uploadLicence);

// Admin: approve, reject, or revoke licence
router.put('/:id/verify', auth, role('admin'), checkVerifyUser, userController.verifyUser);

// Owner or Admin: view private driving licence
router.get('/:id/licence', auth, checkUserId, userController.getLicence);

module.exports = router;
