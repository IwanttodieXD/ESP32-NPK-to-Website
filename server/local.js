/**
 * Local development API server.
 * It mounts the exact same handlers that Vercel uses, so behaviour matches production.
 * For production do NOT run this file - Vercel calls api/* functions directly.
 */
require('dotenv').config();

const express = require('express');
const cors = require('cors');

const app = express();
const port = Number(process.env.PORT) || 3001;

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '32kb' }));

const routes = [
  ['post', '/api/sensor-data', require('../api/sensor-data/index')],
  ['get', '/api/sensor-data/latest', require('../api/sensor-data/latest')],
  ['get', '/api/sensor-data/history', require('../api/sensor-data/history')],
  ['get', '/api/ammonia/latest', require('../api/ammonia/latest')],
  ['get', '/api/ammonia/history', require('../api/ammonia/history')],
  ['get', '/api/device/status', require('../api/device/status')],
  ['get', '/api/health', require('../api/health')],
];

for (const [method, path, handler] of routes) {
  app[method](path, handler);
}

app.use((req, res) => {
  res.status(404).json({ success: false, message: `No API route for ${req.method} ${req.path}` });
});

app.listen(port, () => {
  console.log(`Hairc2Harvest local API running at http://localhost:${port}/api`);
  console.log(`VITE_API_BASE_URL should be http://localhost:${port}/api`);
});
