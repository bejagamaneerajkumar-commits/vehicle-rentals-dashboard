const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const { UPLOAD_DIRS, safeUnlink } = require('../middleware/upload');
const { sanitizeUser } = require('./authController');

async function listUsers(req, res, next) {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json(users.map(sanitizeUser));
  } catch (err) {
    next(err);
  }
}

async function uploadLicence(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a PDF or JPG/JPEG driving licence file.' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      safeUnlink(UPLOAD_DIRS.licences, req.file.path);
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.licenceFile) {
      const oldPath = path.join(UPLOAD_DIRS.licences, path.basename(user.licenceFile));
      safeUnlink(UPLOAD_DIRS.licences, oldPath);
    }

    // Uploading a new licence resets verification status until an admin approves it
    user.licenceFile = req.file.filename;
    user.isVerified = false;
    user.licenceStatus = 'pending';
    user.licenceRejectionReason = '';
    await user.save();

    res.json({
      message: 'Licence uploaded successfully and is pending admin verification.',
      user: sanitizeUser(user)
    });
  } catch (err) {
    if (req.file) {
      safeUnlink(UPLOAD_DIRS.licences, req.file.path);
    }
    next(err);
  }
}

async function verifyUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const requestedStatus = req.body.status;
    const rawReason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

    if (requestedStatus === 'rejected') {
      if (user.licenceFile) {
        const oldPath = path.join(UPLOAD_DIRS.licences, path.basename(user.licenceFile));
        safeUnlink(UPLOAD_DIRS.licences, oldPath);
      }
      user.licenceFile = undefined;
      user.isVerified = false;
      user.licenceStatus = 'rejected';
      user.licenceRejectionReason =
        rawReason || 'Driving licence proof was rejected. Please upload a valid PDF or JPG/JPEG file.';
      await user.save();

      return res.json({
        message: 'Driving licence rejected. The customer will be notified to upload a valid file.',
        user: sanitizeUser(user)
      });
    }

    let isVerified = true;
    if (requestedStatus === 'approved') {
      isVerified = true;
    } else if (requestedStatus === 'pending') {
      isVerified = false;
    } else if (typeof req.body.isVerified === 'boolean') {
      isVerified = req.body.isVerified;
    }

    if (isVerified && !user.licenceFile) {
      return res.status(400).json({ message: 'Cannot verify user without an uploaded driving licence.' });
    }

    user.isVerified = isVerified;
    if (isVerified) {
      user.licenceStatus = 'approved';
    } else if (user.licenceFile) {
      user.licenceStatus = 'pending';
    } else {
      user.licenceStatus = 'none';
    }
    user.licenceRejectionReason = '';
    await user.save();

    res.json({
      message: isVerified ? 'User licence verified.' : 'User verification revoked.',
      user: sanitizeUser(user)
    });
  } catch (err) {
    next(err);
  }
}

async function getLicence(req, res, next) {
  try {
    const isAdmin = req.user.role === 'admin';
    const isOwner = req.user.id === req.params.id;
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!user.licenceFile) {
      return res.status(404).json({ message: 'No licence file uploaded for this user' });
    }

    const safeFileName = path.basename(user.licenceFile);
    const resolvedPath = path.resolve(UPLOAD_DIRS.licences, safeFileName);
    if (!resolvedPath.startsWith(UPLOAD_DIRS.licences + path.sep)) {
      return res.status(400).json({ message: 'Invalid licence file path' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ message: 'Licence file not found on server' });
    }

    const ext = path.extname(safeFileName).toLowerCase();
    const contentType = ext === '.pdf' ? 'application/pdf' : 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="licence-${user._id}${ext}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUsers,
  uploadLicence,
  verifyUser,
  getLicence
};
