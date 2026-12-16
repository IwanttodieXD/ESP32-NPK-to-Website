/**
 * Full-stack backend integration test using an ephemeral in-memory MongoDB.
 * The handlers used here are the exact same modules deployed on Vercel.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { createHandler } = require('../../backend/utils/http');

const postReading = createHandler(require('../../api/sensor-data/index'));
const latestReading = createHandler(require('../../api/sensor-data/latest'));
const historyReading = createHandler(require('../../api/sensor-data/history'));
const ammoniaLatest = createHandler(require('../../api/ammonia/latest'));
const ammoniaHistory = createHandler(require('../../api/ammonia/history'));
const deviceStatus = createHandler(require('../../api/device/status'));
const health = createHandler(require('../../api/health'));

function makeReq({ method = 'GET', body, query = {}, apiKey = 'test-key-123' } = {}) {
  return {
    method,
    body,
    query,
    headers: apiKey ? { 'x-api-key': apiKey } : {},
    on() {},
  };
}

function makeRes() {
  return {
    statusCode: 200,
    payload: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(key, value) {
      this.headers[key] = value;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
    end() {
      return this;
    },
  };
}

async function call(handler, options) {
  const req = makeReq(options);
  const res = makeRes();
  await handler(req, res);
  return { status: res.statusCode, body: res.payload };
}

const npkPayload = {
  deviceId: 'ESP32-001',
  temperature: 28.5,
  moisture: 45.2,
  ec: 1250,
  ph: 6.8,
  nitrogen: 120,
  phosphorus: 85,
  potassium: 150,
};

let mongoServer;

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongoServer.getUri('hairc2harvest_test');
  process.env.DEVICE_API_KEY = 'test-key-123';
  process.env.DEVICE_ID = 'ESP32-001';
});

test.after(async () => {
  await mongoose.disconnect();
  delete globalThis.__hairc2harvestMongo;
  if (mongoServer) await mongoServer.stop();
});

test('POST accepts NPK data without ammonia and never stores a zero ammonia reading', async () => {
  const response = await call(postReading, { method: 'POST', body: npkPayload });
  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.ammoniaStored, false);

  const ammonia = await call(ammoniaLatest);
  assert.equal(ammonia.body.data, null);
  assert.equal(ammonia.body.reading, null);
  assert.equal(ammonia.body.status, 'offline');
});

test('GET latest and history return the stored NPK reading', async () => {
  const latest = await call(latestReading);
  assert.equal(latest.status, 200);
  assert.equal(latest.body.data.temperature, 28.5);
  assert.equal(latest.body.hasData, true);
  assert.ok(latest.body.data.timestamp);

  const history = await call(historyReading, { query: { page: '1', pageSize: '10' } });
  assert.equal(history.body.pagination.total, 1);
  assert.equal(history.body.data[0].moisture, 45.2);
});

test('device status reports ESP32 and NPK online while MQ-137 stays offline', async () => {
  const status = await call(deviceStatus);
  assert.equal(status.body.data.esp32.status, 'online');
  assert.equal(status.body.data.npk.status, 'online');
  assert.equal(status.body.data.ammonia.status, 'offline');
  assert.equal(status.body.data.communication.keyConfigured, true);
  assert.equal(status.body.data.communication.apiKey, undefined);
});

test('a valid ammonia reading is stored separately and marks MQ-137 online', async () => {
  const response = await call(postReading, {
    method: 'POST',
    body: { ...npkPayload, ammonia: 12.5 },
  });
  assert.equal(response.body.data.ammoniaStored, true);

  const latest = await call(ammoniaLatest);
  assert.equal(latest.body.reading, 12.5);
  assert.equal(latest.body.status, 'online');
  assert.ok(latest.body.lastReadingAt);

  const history = await call(ammoniaHistory, { query: { pageSize: '10' } });
  assert.equal(history.body.pagination.total, 1);
  assert.equal(history.body.data[0].ammonia, 12.5);
});

test('health reports a real connected MongoDB', async () => {
  const response = await call(health);
  assert.equal(response.status, 200);
  assert.equal(response.body.mongodb, 'connected');
  assert.equal(response.body.api, 'available');
});

test('malformed, missing and unauthenticated transmissions are rejected', async () => {
  const noKey = await call(postReading, { method: 'POST', body: npkPayload, apiKey: null });
  assert.equal(noKey.status, 401);

  const missingField = await call(postReading, {
    method: 'POST',
    body: { ...npkPayload, potassium: undefined },
  });
  assert.equal(missingField.status, 400);

  const badJson = await call(postReading, {
    method: 'POST',
    body: '{ not json',
  });
  assert.equal(badJson.status, 400);

  const after = await call(latestReading);
  assert.equal(after.body.pagination, undefined);
});
