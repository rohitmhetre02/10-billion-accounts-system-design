import { env } from '../config/env.js';
import { getRedisClient } from '../lib/redis.js';

export function availabilityCacheKey(kind, normalizedIdentifier) {
  if (kind !== 'username' && kind !== 'email') {
    throw new TypeError('Unsupported availability cache type.');
  }
  return `availability:${kind}:${normalizedIdentifier}`;
}

function safeCacheWarning(operation) {
  console.warn(JSON.stringify({
    level: 'warn',
    component: 'availability_cache',
    event: 'operation_failed',
    operation,
  }));
}

export function createAvailabilityCache({
  getClient = getRedisClient,
  ttlSeconds = env.REDIS_AVAILABILITY_TTL_SECONDS,
  cooldownMs = 1000,
  now = Date.now,
  warn = safeCacheWarning,
} = {}) {
  let cooldownUntil = 0;
  const isCoolingDown = () => now() < cooldownUntil;
  const markFailure = (operation) => {
    cooldownUntil = now() + cooldownMs;
    warn(operation);
  };

  return {
    async get(kind, normalizedIdentifier) {
      if (isCoolingDown()) return null;
      try {
        const redis = await getClient();
        if (!redis?.isReady) return null;
        const value = await redis.get(availabilityCacheKey(kind, normalizedIdentifier));
        if (value === '1') return true;
        if (value === '0') return false;
        return null;
      } catch {
        markFailure('get');
        return null;
      }
    },

    async set(kind, normalizedIdentifier, available) {
      if (isCoolingDown()) return false;
      try {
        const redis = await getClient();
        if (!redis?.isReady) return false;
        await redis.set(
          availabilityCacheKey(kind, normalizedIdentifier),
          available ? '1' : '0',
          { EX: ttlSeconds },
        );
        return true;
      } catch {
        markFailure('set');
        return false;
      }
    },

    async invalidate(kind, normalizedIdentifier) {
      if (isCoolingDown()) {
        if (env.REDIS_URL) warn('invalidate');
        return false;
      }
      try {
        const redis = await getClient();
        if (!redis?.isReady) {
          if (!env.REDIS_URL) return false;
          markFailure('invalidate');
          return false;
        }
        await redis.del(availabilityCacheKey(kind, normalizedIdentifier));
        return true;
      } catch {
        markFailure('invalidate');
        return false;
      }
    },
  };
}

export const availabilityCache = createAvailabilityCache();
