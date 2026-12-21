import { createClient } from 'redis';
import { env } from '../config/env.js';

let client;
let connectPromise;
let retryAfter = 0;

function safeRedisLog(level, event) {
  const line = JSON.stringify({ level, component: 'redis', event });
  if (level === 'error') console.error(line);
  else console.warn(line);
}

function getOrCreateClient() {
  if (!env.REDIS_URL) return null;
  if (client) return client;

  client = createClient({
    url: env.REDIS_URL,
    disableOfflineQueue: true,
    commandOptions: {
      timeout: env.REDIS_COMMAND_TIMEOUT_MS,
      rejectInFlight: true,
    },
    socket: {
      connectTimeout: env.REDIS_CONNECT_TIMEOUT_MS,
      reconnectStrategy: (retries) => {
        if (retries >= 3) return false;
        return Math.min(100 * (2 ** retries), 500);
      },
    },
  });
  client.on('error', () => safeRedisLog('warn', 'connection_or_command_failed'));
  client.on('ready', () => {
    retryAfter = 0;
    console.info(JSON.stringify({ level: 'info', component: 'redis', event: 'connected' }));
  });
  client.on('end', () => {
    retryAfter = Date.now() + 5000;
    safeRedisLog('warn', 'connection_closed');
  });
  return client;
}

export async function getRedisClient() {
  const redis = getOrCreateClient();
  if (!redis || redis.isReady) return redis;
  // If node-redis is already reconnecting, do not start a second connection.
  if (redis.isOpen || Date.now() < retryAfter) return null;
  if (connectPromise) return connectPromise;

  connectPromise = redis.connect()
    .then(() => redis.isReady ? redis : null)
    .catch(() => {
      retryAfter = Date.now() + 5000;
      safeRedisLog('warn', 'connection_attempt_failed');
      return null;
    })
    .finally(() => { connectPromise = undefined; });
  return connectPromise;
}

export async function pingRedis() {
  if (!env.REDIS_URL) return 'not_configured';
  const redis = await getRedisClient();
  if (!redis?.isReady) return 'down';
  try {
    await redis.ping();
    return 'up';
  } catch {
    safeRedisLog('warn', 'health_ping_failed');
    return 'down';
  }
}

export async function disconnectRedis() {
  if (client?.isOpen) {
    try {
      await client.quit();
    } catch {
      client.destroy();
    }
  }
}

export function redisConfigured() {
  return Boolean(env.REDIS_URL);
}
