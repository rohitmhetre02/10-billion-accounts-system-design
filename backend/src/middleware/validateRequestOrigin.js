import { env } from '../config/env.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function originError() {
  const error = new Error('Request origin is not allowed.');
  error.status = 403;
  error.code = 'ORIGIN_NOT_ALLOWED';
  return error;
}

function logOriginRejection(req, reason, parsedAllowedOrigin) {
  console.warn('Request origin rejected', {
    method: req.method,
    path: req.path,
    origin: req.get('origin') ?? null,
    secFetchSite: req.get('sec-fetch-site') ?? null,
    host: req.get('host') ?? null,
    configuredFrontendUrl: env.FRONTEND_URL,
    parsedAllowedOrigin,
    reason,
  });
}

/**
 * Browsers attach Origin to state-changing fetch/form requests. Require that
 * browser origin to match the configured frontend exactly. Requests with no
 * Origin remain available to non-browser clients such as Postman and service
 * integrations; this is an Origin-based CSRF check, not API authentication.
 */
export function validateRequestOrigin(req, _res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    next();
    return;
  }

  const allowedOrigin = new URL(env.FRONTEND_URL).origin;
  if (req.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    logOriginRejection(req, 'fetch_metadata', allowedOrigin);
    next(originError());
    return;
  }

  const origin = req.get('origin');
  if (origin && origin !== allowedOrigin) {
    logOriginRejection(req, 'origin_mismatch', allowedOrigin);
    next(originError());
    return;
  }

  next();
}
