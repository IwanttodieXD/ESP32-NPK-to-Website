/** Vercel Serverless Function: GET /api/ammonia/latest */
const { createHandler, requireMethod } = require('../../backend/utils/http');
const { getLatest } = require('../../backend/controllers/ammoniaController');

module.exports = createHandler(async (req, res) => {
  requireMethod(req, 'GET');
  await getLatest(req, res);
});
