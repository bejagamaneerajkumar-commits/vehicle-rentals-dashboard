const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const validate = require('../middleware/validate');
const { uploadDamagePhotos, UPLOAD_DIRS, safeUnlink } = require('../middleware/upload');
const damageController = require('../controllers/damageController');

const router = express.Router();

// Clean up already-uploaded damage photos if multipart body validation fails
function validateAndCleanup(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    if (Array.isArray(req.files)) {
      for (const file of req.files) {
        safeUnlink(UPLOAD_DIRS.damages, file.path);
      }
    }
    const errors = result.array({ onlyFirstError: true }).map((err) => ({
      field: err.path || err.param,
      message: err.msg
    }));
    return res.status(400).json({ message: errors[0].message, errors });
  }
  next();
}

router.use(auth, role('admin'));

router.get(
  '/',
  [query('rental').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid rental ID')],
  validate,
  damageController.listDamages
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid damage report ID')],
  validate,
  damageController.getDamageById
);

router.get(
  '/:id/photos/:filename',
  [
    param('id').isMongoId().withMessage('Invalid damage report ID'),
    param('filename').matches(/^[a-f0-9]+\.(jpg|jpeg)$/i).withMessage('Invalid filename')
  ],
  validate,
  damageController.getDamagePhoto
);

router.post(
  '/',
  uploadDamagePhotos,
  [
    body('rental').isMongoId().withMessage('Valid rental ID is required'),
    body('description').trim().notEmpty().withMessage('Description is required').isLength({ max: 1000 }),
    body('fine').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('Fine must be a non-negative number')
  ],
  validateAndCleanup,
  damageController.createDamage
);

router.put(
  '/:id',
  uploadDamagePhotos,
  [
    param('id').isMongoId().withMessage('Invalid damage report ID'),
    body('description').optional().trim().notEmpty().isLength({ max: 1000 }).withMessage('Invalid description'),
    body('fine').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('Fine must be a non-negative number')
  ],
  validateAndCleanup,
  damageController.updateDamage
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid damage report ID')],
  validate,
  damageController.deleteDamage
);

module.exports = router;
