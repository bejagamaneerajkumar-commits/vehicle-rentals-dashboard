const Maintenance = require('../models/Maintenance');
const Vehicle = require('../models/Vehicle');

async function listMaintenance(req, res, next) {
  try {
    const filter = {};
    if (req.query.vehicle) filter.vehicle = String(req.query.vehicle);
    if (req.query.status) filter.status = String(req.query.status);

    const records = await Maintenance.find(filter)
      .populate('vehicle')
      .sort({ serviceDate: -1, createdAt: -1 });
    res.json(records);
  } catch (err) {
    next(err);
  }
}

async function getMaintenanceById(req, res, next) {
  try {
    const record = await Maintenance.findById(req.params.id).populate('vehicle');
    if (!record) {
      return res.status(404).json({ message: 'Maintenance record not found' });
    }
    res.json(record);
  } catch (err) {
    next(err);
  }
}

async function createMaintenance(req, res, next) {
  try {
    const { vehicle: vehicleId, description, cost, serviceDate, status } = req.body;
    const vehicle = await Vehicle.findById(vehicleId);
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found' });
    }

    const record = await Maintenance.create({
      vehicle: vehicle._id,
      description: String(description).trim(),
      cost: cost !== undefined ? Number(cost) : 0,
      serviceDate: serviceDate ? new Date(serviceDate) : new Date(),
      status: status || 'scheduled'
    });

    if (record.status === 'in-progress' && vehicle.status === 'available') {
      vehicle.set({ status: 'maintenance' });
      await vehicle.save();
    }

    const populated = await Maintenance.findById(record._id).populate('vehicle');
    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
}

async function updateMaintenance(req, res, next) {
  try {
    const record = await Maintenance.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ message: 'Maintenance record not found' });
    }

    const allowed = ['description', 'cost', 'serviceDate', 'status'];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        record[key] = key === 'serviceDate' ? new Date(req.body[key]) : req.body[key];
      }
    }
    await record.save();

    const vehicle = await Vehicle.findById(record.vehicle);
    if (vehicle) {
      if (record.status === 'in-progress' && vehicle.status === 'available') {
        vehicle.set({ status: 'maintenance' });
        await vehicle.save();
      } else if (record.status === 'completed' && vehicle.status === 'maintenance') {
        const ongoing = await Maintenance.findOne({
          vehicle: vehicle._id,
          _id: { $ne: record._id },
          status: 'in-progress'
        });
        if (!ongoing) {
          vehicle.set({ status: 'available' });
          await vehicle.save();
        }
      }
    }

    const populated = await Maintenance.findById(record._id).populate('vehicle');
    res.json(populated);
  } catch (err) {
    next(err);
  }
}

async function deleteMaintenance(req, res, next) {
  try {
    const record = await Maintenance.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ message: 'Maintenance record not found' });
    }
    await record.deleteOne();
    res.json({ message: 'Maintenance record deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMaintenance,
  getMaintenanceById,
  createMaintenance,
  updateMaintenance,
  deleteMaintenance
};
