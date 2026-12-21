import { prisma } from '../lib/prisma.js';
import { availabilityCache } from './availabilityCache.service.js';

export async function checkUsernameAvailability(normalizedUsername, client = prisma, cache = availabilityCache) {
  try {
    const cached = await cache.get('username', normalizedUsername);
    if (typeof cached === 'boolean') return cached;
  } catch {
    // Redis is optional; proceed to CockroachDB on every cache failure.
  }

  try {
    const account = await client.account.findUnique({
      where: { normalizedUsername },
      select: { id: true },
    });
    const available = account === null;
    try {
      await cache.set('username', normalizedUsername, available);
    } catch {
      // A cache write must not affect the database-backed result.
    }
    return available;
  } catch {
    const error = new Error('Username availability is temporarily unavailable.');
    error.status = 503;
    error.code = 'DATABASE_UNAVAILABLE';
    throw error;
  }
}
