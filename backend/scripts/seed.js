const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const rootEnvPath = path.resolve(__dirname, '..', '..', '.env');
const backendEnvPath = path.resolve(__dirname, '..', '.env');
dotenv.config({ path: fs.existsSync(backendEnvPath) ? backendEnvPath : rootEnvPath });

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Vehicle = require('../models/Vehicle');

const SEED_VEHICLES = [
  {
    regNumber: 'TS09HB1001',
    brand: 'Maruti Suzuki',
    model: 'Swift',
    type: 'car',
    category: 'hatchback',
    comfortLevel: 'standard',
    fuel: 'petrol',
    mileage: 22.5,
    seats: 5,
    status: 'available',
    image: '/uploads/vehicles/hatchback-standard.jpg'
  },
  {
    regNumber: 'TS09HB1002',
    brand: 'Hyundai',
    model: 'i20 N Line',
    type: 'car',
    category: 'hatchback',
    comfortLevel: 'premium',
    fuel: 'petrol',
    mileage: 20.2,
    seats: 5,
    status: 'available',
    image: '/uploads/vehicles/hatchback-premium.jpg'
  },
  {
    regNumber: 'TS09SD2001',
    brand: 'Honda',
    model: 'City',
    type: 'car',
    category: 'sedan',
    comfortLevel: 'standard',
    fuel: 'petrol',
    mileage: 18.4,
    seats: 5,
    status: 'available',
    image: '/uploads/vehicles/sedan-standard.jpg'
  },
  {
    regNumber: 'TS09SD2002',
    brand: 'BMW',
    model: '3 Series',
    type: 'car',
    category: 'sedan',
    comfortLevel: 'luxury',
    fuel: 'diesel',
    mileage: 16.0,
    seats: 5,
    status: 'available',
    image: '/uploads/vehicles/sedan-luxury.jpg'
  },
  {
    regNumber: 'TS09SV3001',
    brand: 'Mahindra',
    model: 'XUV700',
    type: 'car',
    category: 'suv',
    comfortLevel: 'premium',
    fuel: 'diesel',
    mileage: 15.5,
    seats: 7,
    status: 'available',
    image: '/uploads/vehicles/suv-premium.jpg'
  },
  {
    regNumber: 'TS09SV3002',
    brand: 'Toyota',
    model: 'Fortuner Legender',
    type: 'car',
    category: 'suv',
    comfortLevel: 'luxury',
    fuel: 'diesel',
    mileage: 12.2,
    seats: 7,
    status: 'available',
    image: '/uploads/vehicles/suv-luxury.jpg'
  },
  {
    regNumber: 'TS09MV4001',
    brand: 'Maruti Suzuki',
    model: 'Ertiga',
    type: 'car',
    category: 'muv',
    comfortLevel: 'standard',
    fuel: 'cng',
    mileage: 26.1,
    seats: 7,
    status: 'available',
    image: '/uploads/vehicles/muv-standard.jpg'
  },
  {
    regNumber: 'TS09MV4002',
    brand: 'Toyota',
    model: 'Innova Hycross',
    type: 'car',
    category: 'muv',
    comfortLevel: 'premium',
    fuel: 'petrol',
    mileage: 19.0,
    seats: 7,
    status: 'available',
    image: '/uploads/vehicles/muv-premium.jpg'
  },
  {
    regNumber: 'TS09SP5001',
    brand: 'Ford',
    model: 'Mustang GT',
    type: 'car',
    category: 'sports',
    comfortLevel: 'premium',
    fuel: 'petrol',
    mileage: 8.5,
    seats: 4,
    status: 'available',
    image: '/uploads/vehicles/sports-premium.jpg'
  },
  {
    regNumber: 'TS09SP5002',
    brand: 'Porsche',
    model: '911 Carrera',
    type: 'car',
    category: 'sports',
    comfortLevel: 'luxury',
    fuel: 'petrol',
    mileage: 9.0,
    seats: 2,
    status: 'available',
    image: '/uploads/vehicles/sports-luxury.jpg'
  },
  {
    regNumber: 'TS09BK6001',
    brand: 'Royal Enfield',
    model: 'Classic 350',
    type: 'bike',
    comfortLevel: 'standard',
    fuel: 'petrol',
    mileage: 35.0,
    seats: 2,
    status: 'available',
    image: '/uploads/vehicles/bike-standard.jpg'
  },
  {
    regNumber: 'TS09SC7001',
    brand: 'Ather',
    model: '450X',
    type: 'scooter',
    comfortLevel: 'standard',
    fuel: 'electric',
    mileage: 105.0,
    seats: 2,
    status: 'available',
    image: '/uploads/vehicles/scooter-standard.jpg'
  },
  {
    regNumber: 'TS09VN8001',
    brand: 'Force',
    model: 'Traveller',
    type: 'van',
    comfortLevel: 'standard',
    fuel: 'diesel',
    mileage: 11.5,
    seats: 12,
    status: 'available',
    image: '/uploads/vehicles/van-standard.jpg'
  }
];

async function seed() {
  await connectDB();

  let created = 0;
  let updated = 0;

  for (const data of SEED_VEHICLES) {
    const existing = await Vehicle.findOne({ regNumber: data.regNumber });
    if (existing) {
      existing.set(data);
      await existing.save();
      updated += 1;
    } else {
      const vehicle = new Vehicle(data);
      await vehicle.save();
      created += 1;
    }
  }

  console.log(`Seed complete: ${created} created, ${updated} updated.`);
  console.log('Place these image files inside backend/uploads/vehicles/ (no hotlinked URLs):');
  for (const item of SEED_VEHICLES) {
    console.log(`  - ${item.image.replace('/uploads/vehicles/', '')} (${item.brand} ${item.model})`);
  }
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
