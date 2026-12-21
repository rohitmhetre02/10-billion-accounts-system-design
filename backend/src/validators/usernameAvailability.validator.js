import { z } from 'zod';
import { normalizedUsernameSchema } from './identifier.schemas.js';

const usernameQuerySchema = z.object({ username: normalizedUsernameSchema });

export function validateUsernameAvailabilityQuery(req, _res, next) {
  const parsed = usernameQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const error = new Error(parsed.error.issues[0]?.message ?? 'Invalid username.');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = parsed.error.issues.map((issue) => ({
      field: 'username',
      code: issue.code === 'invalid_type' ? 'REQUIRED' : 'INVALID_FORMAT',
      message: issue.message,
    }));
    next(error);
    return;
  }

  req.validatedUsername = parsed.data.username;
  next();
}
