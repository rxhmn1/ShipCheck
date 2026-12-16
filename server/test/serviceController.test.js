const assert = require('node:assert/strict');
const { test } = require('node:test');
const Service = require('../models/Service');
const controller = require('../controllers/serviceController');

function patch(t, target, key, replacement) {
  const original = target[key];
  target[key] = replacement;
  t.after(() => {
    target[key] = original;
  });
}

async function invoke(handler, req) {
  const response = {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await handler(req, response);
  return response;
}

test('calculateReadinessScore counts true readiness checks', () => {
  assert.equal(controller.calculateReadinessScore(), 0);
  assert.equal(
    controller.calculateReadinessScore({
      envVarsDocumented: true,
      healthEndpointVerified: false,
      alertsConfigured: true,
    }),
    67
  );
  assert.equal(
    controller.calculateReadinessScore({
      envVarsDocumented: true,
      healthEndpointVerified: true,
      alertsConfigured: true,
    }),
    100
  );
});

test('createService blocks Production Ready until all checks pass', async (t) => {
  let saveCalled = false;
  patch(t, Service.prototype, 'save', async function () {
    saveCalled = true;
    return this;
  });

  const response = await invoke(controller.createService, {
    body: {
      serviceName: 'Payments',
      primaryOwner: 'Alex',
      healthEndpoint: '/health',
      status: 'Production Ready',
      checks: { envVarsDocumented: true },
    },
  });

  assert.equal(response.statusCode, 400);
  assert.match(response.body.error, /^Release Gate blocked:/);
  assert.equal(saveCalled, false);
});

test('createService fills checks defaults and computes the saved score', async (t) => {
  let saved;
  patch(t, Service.prototype, 'save', async function () {
    saved = this;
    return this;
  });

  const response = await invoke(controller.createService, {
    body: {
      serviceName: 'Payments',
      primaryOwner: 'Alex',
      healthEndpoint: '/health',
      checks: { alertsConfigured: true },
    },
  });

  assert.equal(response.statusCode, 201);
  assert.deepEqual(saved.checks.toObject(), {
    envVarsDocumented: false,
    healthEndpointVerified: false,
    alertsConfigured: true,
  });
  assert.equal(saved.readinessScore, 33);
});

test('getServices filters and escapes the case-insensitive search', async (t) => {
  const results = [{ serviceName: 'Payments' }];
  let query;
  let sort;
  patch(t, Service, 'find', (filter) => {
    query = filter;
    return {
      sort(value) {
        sort = value;
        return Promise.resolve(results);
      },
    };
  });

  const response = await invoke(controller.getServices, {
    query: {
      environment: 'Production',
      status: 'Needs Review',
      search: 'pay.*',
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body, results);
  assert.equal(query.environment, 'Production');
  assert.equal(query.status, 'Needs Review');
  assert.equal(query.$or[0].serviceName.source, 'pay\\.\\*');
  assert.equal(query.$or[0].serviceName.flags, 'i');
  assert.deepEqual(sort, { createdAt: -1 });
});

test('getServiceById rejects invalid IDs and returns 404 for missing services', async (t) => {
  let lookupCalled = false;
  patch(t, Service, 'findById', async () => {
    lookupCalled = true;
    return null;
  });

  const invalid = await invoke(controller.getServiceById, {
    params: { id: 'not-an-objectid' },
  });
  const missing = await invoke(controller.getServiceById, {
    params: { id: '507f1f77bcf86cd799439011' },
  });

  assert.equal(invalid.statusCode, 400);
  assert.equal(lookupCalled, true);
  assert.equal(missing.statusCode, 404);
});

test('updateService merges nested checks and resets incomplete readiness status', async (t) => {
  const service = new Service({
    serviceName: 'Payments',
    primaryOwner: 'Alex',
    healthEndpoint: '/health',
    status: 'Production Ready',
    checks: {
      envVarsDocumented: true,
      healthEndpointVerified: true,
      alertsConfigured: true,
    },
  });
  patch(t, Service, 'findById', async () => service);
  patch(t, Service.prototype, 'save', async function () {
    return this;
  });

  const response = await invoke(controller.updateService, {
    params: { id: '507f1f77bcf86cd799439011' },
    body: { checks: { alertsConfigured: false } },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.checks.envVarsDocumented, true);
  assert.equal(response.body.checks.healthEndpointVerified, true);
  assert.equal(response.body.checks.alertsConfigured, false);
  assert.equal(response.body.readinessScore, 67);
  assert.equal(response.body.status, 'Needs Review');
});

test('updateService blocks an incomplete Production Ready request', async (t) => {
  const service = new Service({
    serviceName: 'Payments',
    primaryOwner: 'Alex',
    healthEndpoint: '/health',
  });
  let saveCalled = false;
  patch(t, Service, 'findById', async () => service);
  patch(t, Service.prototype, 'save', async function () {
    saveCalled = true;
    return this;
  });

  const response = await invoke(controller.updateService, {
    params: { id: '507f1f77bcf86cd799439011' },
    body: { status: 'Production Ready' },
  });

  assert.equal(response.statusCode, 400);
  assert.match(response.body.error, /^Release Gate blocked:/);
  assert.equal(saveCalled, false);
});

test('updateService preserves an explicitly requested invalid status for validation', async (t) => {
  const service = new Service({
    serviceName: 'Payments',
    primaryOwner: 'Alex',
    healthEndpoint: '/health',
  });
  patch(t, Service, 'findById', async () => service);
  patch(t, Service.prototype, 'save', async function () {
    await this.validate();
    return this;
  });

  await assert.rejects(
    controller.updateService(
      {
        params: { id: '507f1f77bcf86cd799439011' },
        body: { status: 'Not a valid status' },
      },
      {
        status() {
          return this;
        },
        json() {
          return this;
        },
      }
    ),
    (error) => error.name === 'ValidationError'
  );
  assert.equal(service.status, 'Not a valid status');
});

test('deleteService returns confirmation or 404', async (t) => {
  patch(t, Service, 'findByIdAndDelete', async () => ({ _id: 'deleted' }));
  const deleted = await invoke(controller.deleteService, {
    params: { id: '507f1f77bcf86cd799439011' },
  });
  assert.equal(deleted.statusCode, 200);
  assert.deepEqual(deleted.body, { message: 'Service deleted' });

  patch(t, Service, 'findByIdAndDelete', async () => null);
  const missing = await invoke(controller.deleteService, {
    params: { id: '507f1f77bcf86cd799439011' },
  });
  assert.equal(missing.statusCode, 404);
});
