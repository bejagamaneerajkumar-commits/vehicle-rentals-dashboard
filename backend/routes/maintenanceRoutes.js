const express = require('express');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const maintenanceController = require('../controllers/maintenanceController');
const {
  checkMaintenanceId,
  checkMaintenanceFilter,
  checkCreateMaintenance,
  checkUpdateMaintenance
} = require('../middleware/validators');

const router = express.Router();

// All maintenance routes are Admin-only
router.use(auth, role('admin'));

router.get('/', checkMaintenanceFilter, maintenanceController.listMaintenance);
router.get('/:id', checkMaintenanceId, maintenanceController.getMaintenanceById);
router.post('/', checkCreateMaintenance, maintenanceController.createMaintenance);
router.put('/:id', checkUpdateMaintenance, maintenanceController.updateMaintenance);
router.delete('/:id', checkMaintenanceId, maintenanceController.deleteMaintenance);

module.exports = router;
