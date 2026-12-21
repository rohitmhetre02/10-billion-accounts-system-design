import { app } from './app.js';
import { env } from './config/env.js';
import { disconnectRedis, getRedisClient } from './lib/redis.js';
import { prisma } from './lib/prisma.js';

// Redis is optional; connect asynchronously so API startup never depends on it.
void getRedisClient();

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.info(`AccountCheck API listening on port ${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal) {
  console.info(`${signal} received; closing HTTP server.`);
  server.close(async () => {
    await Promise.allSettled([disconnectRedis(), prisma.$disconnect()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
