const mongoose = require('mongoose');

// Base daily rental prices (INR)
const BASE_PRICE = {
  hatchback: 1200,
  sedan: 1800,
  suv: 2800,
  muv: 2500,
  sports: 5000,
  bike: 500,
  sportsBike: 1200,
  scooter: 400,
  van: 3000
};

// Price multiplier by comfort level
const COMFORT_RATE = {
  standard: 1,
  premium: 1.25,
  luxury: 1.6
};

const vehicleSchema = new mongoose.Schema(
  {
    regNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    brand: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    type: { type: String, enum: ['car', 'bike', 'scooter', 'van'], required: true },
    category: {
      type: String,
      enum: ['hatchback', 'sedan', 'suv', 'muv', 'sports'],
      required: function () { return this.type === 'car'; }
    },
    comfortLevel: { type: String, enum: ['standard', 'premium', 'luxury'], default: 'standard' },
    fuel: { type: String, enum: ['petrol', 'diesel', 'electric', 'cng'], required: true },
    mileage: { type: Number, required: true, min: 0 },
    seats: { type: Number, required: true, min: 1 },
    pricePerDay: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['available', 'maintenance', 'inactive'], default: 'available' },
    image: String,
    bookingVersion: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// Auto-calculate pricePerDay before validation
vehicleSchema.pre('validate', function () {
  let priceKey = this.type;
  if (this.type === 'car') {
    priceKey = this.category;
  } else if (this.type === 'bike' && this.category === 'sports') {
    priceKey = 'sportsBike';
  }

  const base = BASE_PRICE[priceKey];
  const rate = COMFORT_RATE[this.comfortLevel];
  if (base && rate) {
    this.pricePerDay = Math.round(base * rate);
  }
});

module.exports = mongoose.model('Vehicle', vehicleSchema);
