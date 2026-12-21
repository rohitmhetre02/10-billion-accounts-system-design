import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.ts';
import { env } from '../config/env.js';

const globalForPrisma = globalThis;
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

export const prisma =
  globalForPrisma.accountCheckPrisma ??
  new PrismaClient({ adapter });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.accountCheckPrisma = prisma;
}
