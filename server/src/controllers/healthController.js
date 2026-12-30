import mongoose from 'mongoose';
import redis, { isRedisConnected } from '../config/redis.js';

const PING_TIMEOUT_MS = 2000;

async function responds(connected, ping) {
  if (!connected) return false;
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, PING_TIMEOUT_MS, false);
  });
  try {
    return await Promise.race([ping().then(() => true), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /api/health
 * Without MongoDB nothing works, so that is 503. Without Redis the guardrails are degraded.
 */
export async function getHealth(req, res) {
  const [database, cache] = await Promise.all([
    responds(mongoose.connection.readyState === 1, () => mongoose.connection.db.admin().ping()),
    responds(isRedisConnected(), () => redis.ping())
  ]);

  res.status(database ? 200 : 503).json({
    status: !database ? 'DOWN' : cache ? 'UP' : 'DEGRADED',
    subsystems: {
      api: 'HEALTHY',
      database: database ? 'CONNECTED' : 'DISCONNECTED',
      cache: cache ? 'CONNECTED' : 'DISCONNECTED'
    },
    timestamp: new Date().toISOString()
  });
}
