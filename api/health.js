/** Vercel Serverless Function: GET /api/health */
const { createHandler, requireMethod } = require('../backend/utils/http');
const { getHealth } = require('../backend/controllers/healthController');

module.exports = createHandler(async (req, res) => {
  requireMethod(req, 'GET');
  await getHealth(req, res);
});
