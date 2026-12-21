import { prisma } from '../lib/prisma.js';
import { pingRedis } from '../lib/redis.js';

export function createHealthHandler({
  checkDatabase = () => prisma.$queryRaw`SELECT 1`,
  checkRedis = pingRedis,
} = {}) {
  return async function healthHandler(req, res) {
    let database = 'up';
    try {
      await checkDatabase();
    } catch {
      database = 'down';
    }

    let redis = 'down';
    try {
      redis = await checkRedis();
    } catch {
      redis = 'down';
    }

    const databaseAvailable = database === 'up';
    const cacheMessage = redis === 'down' ? '; Redis cache unavailable, database fallback active' : '';
    res.status(databaseAvailable ? 200 : 503).json({
      success: databaseAvailable,
      message: databaseAvailable
        ? `AccountCheck API is running${cacheMessage}`
        : 'AccountCheck API is running but the database is unavailable',
      status: { application: 'up', database, redis },
      ...(!databaseAvailable ? { requestId: req.requestId } : {}),
    });
  };
}

export const healthHandler = createHealthHandler();
