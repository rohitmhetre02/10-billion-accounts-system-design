import { z } from 'zod';
import { normalizeIdentifier } from '../utils/identifiers.js';
import { normalizedEmailSchema, normalizedUsernameSchema } from './identifier.schemas.js';

const loginIdentifierSchema = z.string({
  error: (issue) => issue.input === undefined
    ? 'Username or email is required.'
    : 'Username or email must be a string.',
})
  .transform(normalizeIdentifier)
  .superRefine((identifier, context) => {
    if (!identifier) {
      context.addIssue({ code: 'custom', message: 'Username or email is required.' });
      return;
    }
    const validation = identifier.includes('@')
      ? normalizedEmailSchema.safeParse(identifier)
      : normalizedUsernameSchema.safeParse(identifier);
    if (!validation.success) {
      context.addIssue({
        code: 'custom',
        message: validation.error.issues[0]?.message ?? 'Enter a valid username or email.',
      });
    }
  });

const loginBodySchema = z.object({
  identifier: loginIdentifierSchema,
  password: z.string({
    error: (issue) => issue.input === undefined
      ? 'Password is required.'
      : 'Password must be a string.',
  })
    .min(1, 'Password is required.')
    .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, {
      message: 'Password must be no more than 72 UTF-8 bytes.',
    }),
}).strict();

export function validateLoginBody(req, _res, next) {
  const parsed = loginBodySchema.safeParse(req.body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path[0] ?? 'body',
      code: issue.code === 'invalid_type' ? 'REQUIRED' : 'INVALID_FORMAT',
      message: issue.message,
    }));
    const error = new Error(details[0]?.message ?? 'Invalid login request.');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = details;
    next(error);
    return;
  }

  req.validatedLogin = parsed.data;
  next();
}
