/**
 * Shared MongoDB connection for Vercel Serverless Functions and the local API server.
 * Vercel may reuse the same Node process across invocations, so the connection
 * promise is cached on globalThis instead of being recreated for every request.
 */

require('dotenv').config();
const mongoose = require('mongoose');

const cached = globalThis.__hairc2harvestMongo || {
  conn: null,
  promise: null,
};

globalThis.__hairc2harvestMongo = cached;

function hasUri() {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim());
}

function isConnected() {
  return mongoose.connection.readyState === 1;
}

async function connectDB() {
  if (!hasUri()) {
    const error = new Error('MONGODB_URI is not configured on the server.');
    error.status = 500;
    throw error;
  }

  if (cached.conn && isConnected()) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(process.env.MONGODB_URI.trim(), {
        bufferCommands: false,
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10,
      })
      .then((connection) => {
        cached.conn = connection;
        return connection;
      })
      .catch((error) => {
        cached.promise = null;
        cached.conn = null;
        throw error;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

/**
 * Returns real MongoDB health. Never throws: callers report the actual state.
 */
async function pingDB() {
  if (!hasUri()) return { connected: false, reason: 'MONGODB_URI is not configured' };

  try {
    const connection = await connectDB();
    await connection.connection.db.admin().ping({ serverSelectionTimeoutMS: 3000 });
    return { connected: true, reason: null };
  } catch (error) {
    return { connected: false, reason: error.message || 'Database ping failed' };
  }
}

module.exports = { connectDB, pingDB, isConnected, hasUri };
