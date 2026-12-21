import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'ac_session';
export const JWT_ISSUER = 'accountcheck-api';
export const JWT_AUDIENCE = 'accountcheck-web';

export function authCookieOptions(nodeEnv = env.NODE_ENV) {
  return {
    httpOnly: true,
    secure: nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/v1',
  };
}

const EXPIRY_UNIT_MS = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

export function jwtCookieMaxAge() {
  const match = /^(\d+)(s|m|h|d|w)$/.exec(env.JWT_EXPIRES_IN);
  return Number(match[1]) * EXPIRY_UNIT_MS[match[2]];
}

export function issueAccessToken(accountId) {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: accountId,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    jwtid: randomUUID(),
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
  if (typeof payload !== 'object' || typeof payload.sub !== 'string' || typeof payload.jti !== 'string') {
    throw new Error('Invalid token claims.');
  }
  return payload;
}
