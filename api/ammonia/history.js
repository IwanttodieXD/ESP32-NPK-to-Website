/** Vercel Serverless Function: GET /api/ammonia/history */
const { createHandler, requireMethod } = require('../../backend/utils/http');
const { getHistory } = require('../../backend/controllers/ammoniaController');

module.exports = createHandler(async (req, res) => {
  requireMethod(req, 'GET');
  await getHistory(req, res);
});
