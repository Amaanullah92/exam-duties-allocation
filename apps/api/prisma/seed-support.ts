// Shared helpers for the demo, shortage and performance seed scripts.
// The base seed (seed.ts) stays on its own so tests and docs that rely on it are untouched.
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client';

const BCRYPT_COST = 10;

/** Same login defaults and env overrides as the base seed. */
export const coordinatorEmail =
  process.env.SEED_COORDINATOR_EMAIL ?? 'coordinator@examduties.local';
const coordinatorPassword = process.env.SEED_COORDINATOR_PASSWORD ?? 'Coordinator@123';
export const staffPassword = process.env.SEED_STAFF_PASSWORD ?? 'Staff@123';

/** A Prisma client for whatever DATABASE_URL points at (env var first, then apps/api/.env). */
export function createPrisma(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
}

/** Login email for a staff code, e.g. T-014 -> t014@examduties.local. */
export function staffEmail(code: string): string {
  return `${code.replace('-', '').toLowerCase()}@examduties.local`;
}

/** "09:30" -> 570 minutes from midnight. */
export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Hashes a password once so a seed can reuse it for every staff login. */
export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

/** The database name from DATABASE_URL, printed so nobody seeds the wrong database by mistake. */
export function databaseName(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? '').pathname.slice(1) || '(unknown)';
  } catch {
    return '(unknown)';
  }
}

/**
 * Stops the script unless the database is empty. Roster versions must never be wiped by a seed,
 * and loading staff or sessions twice would clash on unique codes and times.
 */
export async function refuseUnlessEmpty(prisma: PrismaClient): Promise<void> {
  const [versions, users, sessions] = await Promise.all([
    prisma.rosterVersion.count(),
    prisma.user.count(),
    prisma.examSession.count(),
  ]);
  if (versions + users + sessions === 0) return;
  throw new Error(
    `Database "${databaseName()}" is not empty (${versions} roster versions, ${users} users, ` +
      `${sessions} sessions). This seed needs an empty database: run ` +
      '"npx -w apps/api prisma migrate reset" on it first.',
  );
}

/** Creates the one coordinator account and returns its id. */
export async function createCoordinator(prisma: Prisma.TransactionClient): Promise<number> {
  const user = await prisma.user.create({
    data: {
      email: coordinatorEmail,
      passwordHash: await hashPassword(coordinatorPassword),
      role: 'COORDINATOR',
    },
  });
  return user.id;
}

/** Runs a seed's main function, prints any error and always closes the connection. */
export function runSeed(prisma: PrismaClient, main: () => Promise<void>): void {
  main()
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
