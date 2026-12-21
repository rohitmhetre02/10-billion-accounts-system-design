import { z } from 'zod';
import { normalizeEmail, normalizeUsername } from '../utils/identifiers.js';

export const normalizedUsernameSchema = z.string({
  error: (issue) => issue.input === undefined
    ? 'Username is required.'
    : 'Username must be provided as a single string.',
})
  .transform(normalizeUsername)
  .superRefine((username, context) => {
    if (!username) {
      context.addIssue({ code: 'custom', message: 'Username is required.' });
      return;
    }
    if (username.length < 3) context.addIssue({ code: 'custom', message: 'Username must be at least 3 characters long.' });
    if (username.length > 30) context.addIssue({ code: 'custom', message: 'Username must be no more than 30 characters long.' });
    if (!/^[a-z0-9_]+$/.test(username)) {
      context.addIssue({ code: 'custom', message: 'Username may contain only English letters, numbers, and underscores.' });
    }
  });

export const normalizedEmailSchema = z.string({
  error: (issue) => issue.input === undefined
    ? 'Email is required.'
    : 'Email must be provided as a single string.',
})
  .transform(normalizeEmail)
  .superRefine((email, context) => {
    if (!email) {
      context.addIssue({ code: 'custom', message: 'Email is required.' });
      return;
    }
    if (email.length > 254) {
      context.addIssue({ code: 'custom', message: 'Email must be no more than 254 characters long.' });
      return;
    }
    if (!z.email().safeParse(email).success) {
      context.addIssue({ code: 'custom', message: 'Enter a valid email address.' });
    }
  });
