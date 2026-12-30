const express = require('express');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const { uploadDamagePhotos } = require('../middleware/upload');
const damageController = require('../controllers/damageController');
const {
  checkDamageId,
  checkDamageFilter,
  checkDamagePhoto,
  checkCreateDamage,
  checkUpdateDamage
} = require('../middleware/validators');

const router = express.Router();

// All damage routes are Admin-only
router.use(auth, role('admin'));

router.get('/', checkDamageFilter, damageController.listDamages);
router.get('/:id', checkDamageId, damageController.getDamageById);
router.get('/:id/photos/:filename', checkDamagePhoto, damageController.getDamagePhoto);
router.post('/', uploadDamagePhotos, checkCreateDamage, damageController.createDamage);
router.put('/:id', uploadDamagePhotos, checkUpdateDamage, damageController.updateDamage);
router.delete('/:id', checkDamageId, damageController.deleteDamage);

module.exports = router;
