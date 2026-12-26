const mongoose = require('mongoose');

const maintenanceSchema = new mongoose.Schema({
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
  description: { type: String, required: true, trim: true },
  cost: { type: Number, default: 0, min: 0 },
  serviceDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['scheduled', 'in-progress', 'completed'], default: 'scheduled' }
}, { timestamps: true });

module.exports = mongoose.model('Maintenance', maintenanceSchema);
