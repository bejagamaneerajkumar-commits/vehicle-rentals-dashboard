const mongoose = require('mongoose');

const damageReportSchema = new mongoose.Schema({
  rental: { type: mongoose.Schema.Types.ObjectId, ref: 'Rental', required: true },
  description: { type: String, required: true, trim: true },
  photos: [String],
  fine: { type: Number, default: 0, min: 0 }
}, { timestamps: true });

module.exports = mongoose.model('DamageReport', damageReportSchema);
