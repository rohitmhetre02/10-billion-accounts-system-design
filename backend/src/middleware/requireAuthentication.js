import { AUTH_COOKIE_NAME, verifyAccessToken } from '../services/jwt.service.js';

function readCookie(req, cookieName) {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const prefix = `${cookieName}=`;
  const item = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return item ? item.slice(prefix.length) : null;
}

export function requireAuthentication(req, _res, next) {
  const token = readCookie(req, AUTH_COOKIE_NAME);
  if (!token) {
    const error = new Error('Authentication is required.');
    error.status = 401;
    error.code = 'UNAUTHENTICATED';
    next(error);
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    req.auth = { accountId: payload.sub, tokenId: payload.jti };
    next();
  } catch {
    const error = new Error('Authentication is required.');
    error.status = 401;
    error.code = 'UNAUTHENTICATED';
    next(error);
  }
}
