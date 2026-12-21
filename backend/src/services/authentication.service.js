import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma.js';

const loginAccountSelect = {
  id: true,
  fullName: true,
  username: true,
  email: true,
  createdAt: true,
  passwordHash: true,
};

const publicAccountSelect = {
  id: true,
  fullName: true,
  username: true,
  email: true,
  createdAt: true,
};

function serviceError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function isDatabaseConnectionError(error) {
  const codes = [error?.code, error?.sqlState, error?.cause?.code, error?.cause?.sqlState]
    .filter((code) => typeof code === 'string');
  return codes.some((code) => [
    'P1000', 'P1001', 'P1002', 'P1017', 'P2024',
    'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND',
  ].includes(code));
}

export async function loginAccount({ identifier, password }, client = prisma) {
  let account;
  try {
    account = identifier.includes('@')
      ? await client.account.findUnique({
        where: { normalizedEmail: identifier },
        select: loginAccountSelect,
      })
      : await client.account.findUnique({
        where: { normalizedUsername: identifier },
        select: loginAccountSelect,
      });
  } catch (error) {
    if (isDatabaseConnectionError(error)) {
      throw serviceError(503, 'DATABASE_UNAVAILABLE', 'Login is temporarily unavailable. Please try again.');
    }
    const safeError = serviceError(500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
    safeError.cause = error;
    throw safeError;
  }

  const passwordMatches = account
    ? await bcrypt.compare(password, account.passwordHash)
    : false;
  if (!account || !passwordMatches) {
    throw serviceError(401, 'INVALID_CREDENTIALS', 'Invalid username/email or password.');
  }

  const { passwordHash: _passwordHash, ...user } = account;
  return user;
}

export async function getAccountById(accountId, client = prisma) {
  try {
    const account = await client.account.findUnique({
      where: { id: accountId },
      select: publicAccountSelect,
    });
    if (!account) {
      throw serviceError(401, 'UNAUTHENTICATED', 'Authentication is required.');
    }
    return account;
  } catch (error) {
    if (error.status) throw error;
    if (isDatabaseConnectionError(error)) {
      throw serviceError(503, 'DATABASE_UNAVAILABLE', 'Account data is temporarily unavailable. Please try again.');
    }
    const safeError = serviceError(500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
    safeError.cause = error;
    throw safeError;
  }
}
