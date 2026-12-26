const fs = require('fs');
const path = require('path');
const DamageReport = require('../models/DamageReport');
const Rental = require('../models/Rental');
const { UPLOAD_DIRS, safeUnlink } = require('../middleware/upload');

function cleanupUploadedFiles(files) {
  if (!Array.isArray(files)) return;
  for (const file of files) {
    safeUnlink(UPLOAD_DIRS.damages, file.path);
  }
}

async function listDamages(req, res, next) {
  try {
    const filter = {};
    if (req.query.rental) filter.rental = String(req.query.rental);

    const reports = await DamageReport.find(filter)
      .populate({
        path: 'rental',
        populate: [
          { path: 'user', select: 'name email' },
          { path: 'vehicle', select: 'brand model regNumber' }
        ]
      })
      .sort({ createdAt: -1 });
    res.json(reports);
  } catch (err) {
    next(err);
  }
}

async function getDamageById(req, res, next) {
  try {
    const report = await DamageReport.findById(req.params.id).populate({
      path: 'rental',
      populate: [
        { path: 'user', select: 'name email' },
        { path: 'vehicle', select: 'brand model regNumber' }
      ]
    });
    if (!report) {
      return res.status(404).json({ message: 'Damage report not found' });
    }
    res.json(report);
  } catch (err) {
    next(err);
  }
}

async function createDamage(req, res, next) {
  try {
    const { rental: rentalId, description, fine } = req.body;
    const rental = await Rental.findById(rentalId);
    if (!rental) {
      cleanupUploadedFiles(req.files);
      return res.status(404).json({ message: 'Rental not found' });
    }

    const photos = Array.isArray(req.files) ? req.files.map((f) => f.filename) : [];

    const report = await DamageReport.create({
      rental: rental._id,
      description: String(description).trim(),
      fine: fine !== undefined ? Number(fine) : 0,
      photos
    });

    const populated = await DamageReport.findById(report._id).populate({
      path: 'rental',
      populate: [
        { path: 'user', select: 'name email' },
        { path: 'vehicle', select: 'brand model regNumber' }
      ]
    });
    res.status(201).json(populated);
  } catch (err) {
    cleanupUploadedFiles(req.files);
    next(err);
  }
}

async function updateDamage(req, res, next) {
  try {
    const report = await DamageReport.findById(req.params.id);
    if (!report) {
      cleanupUploadedFiles(req.files);
      return res.status(404).json({ message: 'Damage report not found' });
    }

    if (req.body.description !== undefined) {
      report.description = String(req.body.description).trim();
    }
    if (req.body.fine !== undefined) {
      report.fine = Number(req.body.fine);
    }
    if (Array.isArray(req.files) && req.files.length > 0) {
      report.photos.push(...req.files.map((f) => f.filename));
    }

    await report.save();
    res.json(report);
  } catch (err) {
    cleanupUploadedFiles(req.files);
    next(err);
  }
}

async function deleteDamage(req, res, next) {
  try {
    const report = await DamageReport.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ message: 'Damage report not found' });
    }

    for (const filename of report.photos || []) {
      safeUnlink(UPLOAD_DIRS.damages, path.join(UPLOAD_DIRS.damages, path.basename(filename)));
    }

    await report.deleteOne();
    res.json({ message: 'Damage report deleted' });
  } catch (err) {
    next(err);
  }
}

async function getDamagePhoto(req, res, next) {
  try {
    const report = await DamageReport.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ message: 'Damage report not found' });
    }

    const requested = path.basename(String(req.params.filename || ''));
    if (!report.photos.includes(requested)) {
      return res.status(404).json({ message: 'Photo not found on this damage report' });
    }

    const resolvedPath = path.resolve(UPLOAD_DIRS.damages, requested);
    if (!resolvedPath.startsWith(UPLOAD_DIRS.damages + path.sep) || !fs.existsSync(resolvedPath)) {
      return res.status(404).json({ message: 'Photo file not found' });
    }

    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listDamages,
  getDamageById,
  createDamage,
  updateDamage,
  deleteDamage,
  getDamagePhoto
};
