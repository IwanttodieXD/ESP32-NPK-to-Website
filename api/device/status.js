/** Vercel Serverless Function: GET /api/device/status */
const { createHandler, requireMethod } = require('../../backend/utils/http');
const { getStatus } = require('../../backend/controllers/deviceController');

module.exports = createHandler(async (req, res) => {
  requireMethod(req, 'GET');
  await getStatus(req, res);
});
