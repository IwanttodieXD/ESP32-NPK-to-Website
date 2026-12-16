/**
 * Vercel Serverless Function: POST /api/sensor-data
 * File-based routing makes this file discoverable by Vercel automatically.
 */
const { createHandler, requireMethod } = require('../../backend/utils/http');
const { postReading } = require('../../backend/controllers/sensorController');

module.exports = createHandler(async (req, res) => {
  requireMethod(req, 'POST');
  await postReading(req, res);
});
