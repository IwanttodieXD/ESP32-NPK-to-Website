/** Vercel Serverless Function: GET /api/sensor-data/latest */
const { createHandler, requireMethod } = require('../../backend/utils/http');
const { getLatest } = require('../../backend/controllers/sensorController');

module.exports = createHandler(async (req, res) => {
  requireMethod(req, 'GET');
  await getLatest(req, res);
});
