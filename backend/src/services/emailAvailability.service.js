import { prisma } from '../lib/prisma.js';
import { availabilityCache } from './availabilityCache.service.js';

export async function checkEmailAvailability(normalizedEmail, client = prisma, cache = availabilityCache) {
  try {
    const cached = await cache.get('email', normalizedEmail);
    if (typeof cached === 'boolean') return cached;
  } catch {
    // Redis is optional; proceed to CockroachDB on every cache failure.
  }

  try {
    const account = await client.account.findUnique({
      where: { normalizedEmail },
      select: { id: true },
    });
    const available = account === null;
    try {
      await cache.set('email', normalizedEmail, available);
    } catch {
      // A cache write must not affect the database-backed result.
    }
    return available;
  } catch {
    const error = new Error('Email availability is temporarily unavailable.');
    error.status = 503;
    error.code = 'DATABASE_UNAVAILABLE';
    throw error;
  }
}
