const test = require('node:test');
const assert = require('node:assert/strict');
const { deviceStatus, npkStatus, ammoniaStatus } = require('../../backend/utils/status');

const now = Date.now();

test('device is offline until a real transmission exists', () => {
  assert.equal(deviceStatus(null, now).status, 'offline');
  assert.equal(deviceStatus(new Date(now - 2000), now).status, 'online');
  assert.equal(deviceStatus(new Date(now - 120000), now).status, 'offline');
});

test('NPK status distinguishes waiting, live and stale data', () => {
  assert.equal(npkStatus(null, now).status, 'waiting_for_data');
  assert.equal(npkStatus(new Date(now - 1000), now).status, 'online');
  assert.equal(npkStatus(new Date(now - 200000), now).status, 'stale');
});

test('MQ-137 uses its own 30 second window and never inherits device state', () => {
  assert.equal(ammoniaStatus(null, now).status, 'offline');
  assert.equal(ammoniaStatus(new Date(now - 1000), now).status, 'online');
  assert.equal(ammoniaStatus(new Date(now - 31000), now).status, 'offline');
});
