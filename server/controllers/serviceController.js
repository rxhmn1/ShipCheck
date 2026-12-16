const mongoose = require('mongoose');
const Service = require('../models/Service');

const defaultChecks = {
  envVarsDocumented: false,
  healthEndpointVerified: false,
  alertsConfigured: false,
};

function calculateReadinessScore(checks = {}) {
  const passedCount = Object.keys(defaultChecks).filter(
    (check) => checks[check] === true
  ).length;

  return Math.round((passedCount / 3) * 100);
}

function isValidServiceId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function invalidServiceId(res) {
  return res.status(400).json({ error: 'Invalid service ID' });
}

async function createService(req, res) {
  const body = req.body || {};
  const checks = { ...defaultChecks, ...(body.checks || {}) };
  const readinessScore = calculateReadinessScore(checks);

  if (body.status === 'Production Ready' && readinessScore < 100) {
    return res.status(400).json({
      error:
        'Release Gate blocked: All 3 readiness checks must pass (100%) before marking Production Ready.',
    });
  }

  const service = new Service({
    ...body,
    checks,
    readinessScore,
  });
  const createdService = await service.save();

  return res.status(201).json(createdService);
}

async function getServices(req, res) {
  const filter = {};

  if (req.query.environment) {
    filter.environment = req.query.environment;
  }
  if (req.query.status) {
    filter.status = req.query.status;
  }
  if (req.query.search) {
    const escapedSearch = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchRegex = new RegExp(escapedSearch, 'i');
    filter.$or = [
      { serviceName: searchRegex },
      { primaryOwner: searchRegex },
    ];
  }

  const services = await Service.find(filter).sort({ createdAt: -1 });
  return res.status(200).json(services);
}

async function getServiceById(req, res) {
  if (!isValidServiceId(req.params.id)) {
    return invalidServiceId(res);
  }

  const service = await Service.findById(req.params.id);
  if (!service) {
    return res.status(404).json({ error: 'Service not found' });
  }

  return res.status(200).json(service);
}

async function updateService(req, res) {
  if (!isValidServiceId(req.params.id)) {
    return invalidServiceId(res);
  }

  const service = await Service.findById(req.params.id);
  if (!service) {
    return res.status(404).json({ error: 'Service not found' });
  }

  const updates = req.body || {};
  const updatedChecks = {
    ...defaultChecks,
    ...(service.checks ? service.checks.toObject() : {}),
    ...(updates.checks || {}),
  };
  const readinessScore = calculateReadinessScore(updatedChecks);
  const requestedStatus = updates.status;

  if (requestedStatus === 'Production Ready' && readinessScore < 100) {
    return res.status(400).json({
      error:
        'Release Gate blocked: All 3 readiness checks must pass (100%) before marking Production Ready.',
    });
  }

  const allowedFields = [
    'serviceName',
    'environment',
    'primaryOwner',
    'backupOwner',
    'healthEndpoint',
    'rollbackCommand',
    'status',
  ];
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(updates, field)) {
      service[field] = updates[field];
    }
  }
  service.checks = updatedChecks;
  service.readinessScore = readinessScore;

  if (readinessScore < 100 && requestedStatus === undefined) {
    service.status = 'Needs Review';
  }

  const updatedService = await service.save();
  return res.status(200).json(updatedService);
}

async function deleteService(req, res) {
  if (!isValidServiceId(req.params.id)) {
    return invalidServiceId(res);
  }

  const deletedService = await Service.findByIdAndDelete(req.params.id);
  if (!deletedService) {
    return res.status(404).json({ error: 'Service not found' });
  }

  return res.status(200).json({ message: 'Service deleted' });
}

module.exports = {
  calculateReadinessScore,
  createService,
  getServices,
  getServiceById,
  updateService,
  deleteService,
};
