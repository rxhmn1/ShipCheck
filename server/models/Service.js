const mongoose = require('mongoose');

const checksSchema = new mongoose.Schema(
  {
    envVarsDocumented: { type: Boolean, default: false },
    healthEndpointVerified: { type: Boolean, default: false },
    alertsConfigured: { type: Boolean, default: false },
  },
  { _id: false }
);

const serviceSchema = new mongoose.Schema(
  {
    serviceName: { type: String, required: true, trim: true },
    environment: {
      type: String,
      enum: ['Staging', 'Production'],
      default: 'Staging',
    },
    primaryOwner: { type: String, required: true, trim: true },
    backupOwner: { type: String, default: '', trim: true },
    healthEndpoint: { type: String, required: true, trim: true },
    rollbackCommand: { type: String, default: '', trim: true },
    checks: { type: checksSchema, default: () => ({}) },
    readinessScore: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['Needs Review', 'Production Ready'],
      default: 'Needs Review',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Service', serviceSchema);
