const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

function sanitizeUser(user) {
  let licenceStatus = user.licenceStatus || 'none';
  if (licenceStatus === 'none') {
    if (user.isVerified) {
      licenceStatus = 'approved';
    } else if (user.licenceFile) {
      licenceStatus = 'pending';
    }
  }

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    licenceFile: Boolean(user.licenceFile),
    isVerified: user.isVerified,
    licenceStatus,
    licenceRejectionReason: user.licenceRejectionReason || '',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function signToken(user) {
  if (!process.env.JWT_SECRET) {
    const err = new Error('Server JWT_SECRET is not configured');
    err.statusCode = 500;
    throw err;
  }
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '7d' }
  );
}

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);

    // Never accept role or isVerified from registration input
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash
    });

    const token = signToken(user);
    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const matches = await bcrypt.compare(String(password), user.passwordHash);
    if (!matches) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

let adminSetupInFlight = false;

async function getAdminStatus(req, res, next) {
  try {
    const adminCount = await User.countDocuments({ role: 'admin' });
    res.json({
      hasAdmin: adminCount > 0,
      setupAvailable: adminCount === 0
    });
  } catch (err) {
    next(err);
  }
}

async function setupFirstAdmin(req, res, next) {
  if (adminSetupInFlight) {
    return res.status(409).json({ message: 'Admin setup is already in progress. Please try again.' });
  }
  adminSetupInFlight = true;
  try {
    const existingAdminCount = await User.countDocuments({ role: 'admin' });
    if (existingAdminCount > 0) {
      return res.status(403).json({
        message: 'An admin account already exists. Please sign in through the Admin Login page.'
      });
    }

    const { name, email, password } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();

    const existingEmail = await User.findOne({ email: normalizedEmail });
    if (existingEmail) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const adminUser = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'admin',
      isVerified: true
    });

    const token = signToken(adminUser);
    res.status(201).json({
      message: 'First admin account created successfully. Admin setup is now locked.',
      token,
      user: sanitizeUser(adminUser)
    });
  } catch (err) {
    next(err);
  } finally {
    adminSetupInFlight = false;
  }
}

module.exports = {
  register,
  login,
  getMe,
  getAdminStatus,
  setupFirstAdmin,
  sanitizeUser
};
