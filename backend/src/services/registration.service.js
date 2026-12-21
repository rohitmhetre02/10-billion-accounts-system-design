import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { availabilityCache } from './availabilityCache.service.js';

const MAX_SERIALIZATION_ATTEMPTS = 3;
const RETRYABLE_CODES = new Set(['P2034', '40001', '40P01']);
const CONNECTION_CODES = new Set(['P1000', 'P1001', 'P1002', 'P1017', 'P2024', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND']);
const publicUserSelect = {
  id: true,
  fullName: true,
  username: true,
  email: true,
  createdAt: true,
};

function errorCodes(error) {
  const codes = [];
  let current = error;
  for (let depth = 0; current && depth < 4; depth += 1) {
    if (typeof current.code === 'string') codes.push(current.code);
    if (typeof current.sqlState === 'string') codes.push(current.sqlState);
    if (typeof current.originalCode === 'string') codes.push(current.originalCode);
    const adapterCause = current.meta?.driverAdapterError?.cause;
    if (typeof adapterCause?.originalCode === 'string') codes.push(adapterCause.originalCode);
    if (typeof adapterCause?.sqlState === 'string') codes.push(adapterCause.sqlState);
    current = current.cause;
  }
  return codes;
}

function uniqueConstraintFields(error) {
  const targets = [
    error?.meta?.target,
    error?.constraint,
    error?.constraint_name,
    error?.cause?.constraint,
    error?.meta?.driverAdapterError?.cause?.constraint,
    error?.meta?.driverAdapterError?.cause?.constraint?.index,
  ]
    .flat(Infinity)
    .filter((value) => typeof value === 'string')
    .join(' ')
    .toLowerCase();
  const fields = [];
  if (targets.includes('normalizedusername')) fields.push('username');
  if (targets.includes('normalizedemail')) fields.push('email');
  return fields;
}

function createHttpError(status, code, message, details) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  if (details) error.details = details;
  return error;
}

function duplicateIdentifierError(fields) {
  if (fields.length === 1 && fields[0] === 'username') {
    return createHttpError(409, 'USERNAME_TAKEN', 'Username is already taken.', [
      { field: 'username', code: 'DUPLICATE', message: 'Choose another username.' },
    ]);
  }
  if (fields.length === 1 && fields[0] === 'email') {
    return createHttpError(409, 'EMAIL_TAKEN', 'Email is already registered.', [
      { field: 'email', code: 'DUPLICATE', message: 'Use another email address.' },
    ]);
  }
  return createHttpError(409, 'IDENTIFIER_TAKEN', 'Username or email is already in use.');
}

function isUniqueViolation(codes) {
  return codes.includes('P2002') || codes.includes('23505');
}

function isRetryable(codes) {
  return codes.some((code) => RETRYABLE_CODES.has(code));
}

function isConnectionFailure(codes) {
  return codes.some((code) => CONNECTION_CODES.has(code));
}

async function invalidateAvailabilityBestEffort(cache, kind, normalizedIdentifier) {
  try {
    await cache.invalidate(kind, normalizedIdentifier);
  } catch {
    // Cache invalidation cannot undo or change a successful CockroachDB insert.
    console.warn(JSON.stringify({
      level: 'warn',
      component: 'availability_cache',
      event: 'registration_invalidation_failed',
      identifierType: kind,
    }));
  }
}

export async function registerAccount(registration, {
  client = prisma,
  cache = availabilityCache,
  hashPassword = bcrypt.hash,
  saltRounds = env.BCRYPT_SALT_ROUNDS,
  wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
} = {}) {
  const passwordHash = await hashPassword(registration.password, saltRounds);
  const data = {
    fullName: registration.fullName,
    username: registration.username,
    normalizedUsername: registration.username,
    email: registration.email,
    normalizedEmail: registration.email,
    passwordHash,
  };

  for (let attempt = 1; attempt <= MAX_SERIALIZATION_ATTEMPTS; attempt += 1) {
    try {
      const user = await client.account.create({ data, select: publicUserSelect });
      await Promise.all([
        invalidateAvailabilityBestEffort(cache, 'username', data.normalizedUsername),
        invalidateAvailabilityBestEffort(cache, 'email', data.normalizedEmail),
      ]);
      return { user };
    } catch (error) {
      const codes = errorCodes(error);
      if (isUniqueViolation(codes)) {
        throw duplicateIdentifierError(uniqueConstraintFields(error));
      }
      if (isRetryable(codes)) {
        if (attempt < MAX_SERIALIZATION_ATTEMPTS) {
          await wait(20 * (2 ** (attempt - 1)));
          continue;
        }
        throw createHttpError(503, 'DATABASE_RETRY_EXHAUSTED', 'Registration is temporarily unavailable. Please try again.');
      }
      if (isConnectionFailure(codes)) {
        throw createHttpError(503, 'DATABASE_UNAVAILABLE', 'Registration is temporarily unavailable. Please try again.');
      }

      const safeError = createHttpError(500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
      safeError.cause = error;
      throw safeError;
    }
  }

  throw createHttpError(503, 'DATABASE_RETRY_EXHAUSTED', 'Registration is temporarily unavailable. Please try again.');
}
