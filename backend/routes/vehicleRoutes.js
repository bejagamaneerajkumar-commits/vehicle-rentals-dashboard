const express = require('express');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const { uploadVehicleImage } = require('../middleware/upload');
const vehicleController = require('../controllers/vehicleController');
const {
  checkVehicleId,
  checkVehicleFilters,
  checkCreateVehicle,
  checkUpdateVehicle
} = require('../middleware/validators');

const router = express.Router();

// Public: list and get vehicles
router.get('/', checkVehicleFilters, vehicleController.listVehicles);
router.get('/:id', checkVehicleId, vehicleController.getVehicleById);

// Admin: create, update (PUT only), delete, upload image
router.post('/', auth, role('admin'), checkCreateVehicle, vehicleController.createVehicle);
router.put('/:id', auth, role('admin'), checkUpdateVehicle, vehicleController.updateVehicle);
router.delete('/:id', auth, role('admin'), checkVehicleId, vehicleController.deleteVehicle);
router.post('/:id/image', auth, role('admin'), checkVehicleId, uploadVehicleImage, vehicleController.uploadVehicleImage);

module.exports = router;
