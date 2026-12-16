const test = require('node:test');
const assert = require('node:assert/strict');
const { validateSensorPayload } = require('../../backend/utils/validation');

const validPayload = {
  deviceId: 'ESP32-001',
  temperature: 28.5,
  moisture: 45.2,
  ec: 1250,
  ph: 6.8,
  nitrogen: 120,
  phosphorus: 85,
  potassium: 150,
};

test('accepts a valid seven-field NPK payload without ammonia', () => {
  const result = validateSensorPayload(validPayload);
  assert.equal(result.deviceId, 'ESP32-001');
  assert.equal(result.ammonia, null);
  assert.equal(Object.keys(result.reading).length, 7);
});

test('accepts an optional valid ammonia reading', () => {
  const result = validateSensorPayload({ ...validPayload, ammonia: 12.5 });
  assert.equal(result.ammonia, 12.5);
});

test('rejects missing required fields', () => {
  const { potassium, ...incomplete } = validPayload;
  assert.throws(() => validateSensorPayload(incomplete), /potassium must be a finite number/);
});

test('rejects non-numeric values', () => {
  assert.throws(
    () => validateSensorPayload({ ...validPayload, moisture: '45.2' }),
    /moisture must be a finite number/
  );
});

test('does not turn empty or null ammonia into zero', () => {
  assert.equal(validateSensorPayload({ ...validPayload, ammonia: null }).ammonia, null);
  assert.equal(validateSensorPayload({ ...validPayload, ammonia: '' }).ammonia, null);
  assert.equal(validateSensorPayload({ ...validPayload, ammonia: 0 }).ammonia, 0);
});

test('rejects an unknown device id', () => {
  assert.throws(
    () => validateSensorPayload({ ...validPayload, deviceId: 'UNKNOWN-1' }),
    /Unknown deviceId/
  );
});

test('rejects malformed body shapes', () => {
  assert.throws(() => validateSensorPayload([]), /JSON object/);
  assert.throws(() => validateSensorPayload(null), /JSON object/);
});
