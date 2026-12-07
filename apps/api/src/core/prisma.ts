// The one shared Prisma client. Every module imports `prisma` from here instead of creating its own.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { config } from './config';

// Prisma 7 talks to Postgres through a driver adapter; one instance means one connection pool.
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.DATABASE_URL }),
});
