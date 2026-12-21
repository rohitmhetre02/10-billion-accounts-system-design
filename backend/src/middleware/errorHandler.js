import { randomUUID } from 'node:crypto';

export function errorHandler(error, req, res, _next) {
  const requestId = req.requestId ?? randomUUID();
  const status = Number.isInteger(error.status) ? error.status : 500;
  const code = error.code ?? (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message = status === 500 ? 'An unexpected server error occurred.' : error.message;

  if (status >= 500) {
    req.log?.error?.({ err: error, requestId }, 'Request failed');
  }

  res.status(status).json({
    success: false,
    error: {
      code,
      message,
      ...(error.details ? { details: error.details } : {}),
    },
    requestId,
  });
}
