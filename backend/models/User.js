const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  licenceFile: String,
  isVerified: { type: Boolean, default: false },
  licenceStatus: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
  licenceRejectionReason: { type: String, trim: true, maxlength: 300, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
