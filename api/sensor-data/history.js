/** Vercel Serverless Function: GET /api/sensor-data/history */
const { createHandler, requireMethod } = require('../../backend/utils/http');
const { getHistory } = require('../../backend/controllers/sensorController');

module.exports = createHandler(async (req, res) => {
  requireMethod(req, 'GET');
  await getHistory(req, res);
});
