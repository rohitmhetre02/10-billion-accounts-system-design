import { z } from 'zod';
import { normalizedEmailSchema } from './identifier.schemas.js';

const emailQuerySchema = z.object({ email: normalizedEmailSchema });

export function validateEmailAvailabilityQuery(req, _res, next) {
  const parsed = emailQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const error = new Error(parsed.error.issues[0]?.message ?? 'Invalid email address.');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = parsed.error.issues.map((issue) => ({
      field: 'email',
      code: issue.code === 'invalid_type' ? 'REQUIRED' : 'INVALID_FORMAT',
      message: issue.message,
    }));
    next(error);
    return;
  }

  req.validatedEmail = parsed.data.email;
  next();
}
