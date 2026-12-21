import { z } from 'zod';
import { normalizedEmailSchema, normalizedUsernameSchema } from './identifier.schemas.js';

const registrationBodySchema = z.object({
  fullName: z.string({
    error: (issue) => issue.input === undefined
      ? 'Full name is required.'
      : 'Full name must be a string.',
  })
    .transform((value) => value.trim())
    .pipe(z.string()
      .min(2, 'Full name must be at least 2 characters long.')
      .max(100, 'Full name must be no more than 100 characters long.')),
  username: normalizedUsernameSchema,
  email: normalizedEmailSchema,
  password: z.string({
    error: (issue) => issue.input === undefined
      ? 'Password is required.'
      : 'Password must be a string.',
  })
    .min(8, 'Password must be at least 8 characters long.')
    .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, {
      message: 'Password must be no more than 72 UTF-8 bytes.',
    }),
}).strict();

export function validateRegistrationBody(req, _res, next) {
  const parsed = registrationBodySchema.safeParse(req.body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path[0] ?? 'body',
      code: issue.code === 'invalid_type' ? 'REQUIRED' : 'INVALID_FORMAT',
      message: issue.message,
    }));
    const error = new Error(details[0]?.message ?? 'Invalid registration request.');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = details;
    next(error);
    return;
  }

  req.validatedRegistration = parsed.data;
  next();
}
