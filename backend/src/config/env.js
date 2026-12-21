import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FRONTEND_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().url().refine((value) => /^rediss?:\/\//i.test(value), 'REDIS_URL must use redis:// or rediss://').optional(),
  REDIS_AVAILABILITY_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(30),
  REDIS_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(100).max(10000).default(1000),
  REDIS_COMMAND_TIMEOUT_MS: z.coerce.number().int().min(50).max(10000).default(750),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must contain at least 32 characters'),
  JWT_EXPIRES_IN: z.string().regex(/^\d+(s|m|h|d|w)$/, 'JWT_EXPIRES_IN must use seconds, minutes, hours, days, or weeks (for example 15m)').default('15m'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const env = Object.freeze(parsed.data);
