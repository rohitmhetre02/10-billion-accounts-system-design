import { env } from '../config/env.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function originError() {
  const error = new Error('Request origin is not allowed.');
  error.status = 403;
  error.code = 'ORIGIN_NOT_ALLOWED';
  return error;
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

  if (req.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    next(originError());
    return;
  }

  const origin = req.get('origin');
  if (origin && origin !== new URL(env.FRONTEND_URL).origin) {
    next(originError());
    return;
  }

  next();
}
