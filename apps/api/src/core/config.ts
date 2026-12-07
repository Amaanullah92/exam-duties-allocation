// Reads and validates environment variables once, so the rest of the API gets typed values.
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET is required and must be at least 16 characters'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
});

/** The validated settings the API runs with. */
export type Config = z.infer<typeof envSchema>;

/** Parses the given environment, or stops the process with a readable list of problems. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  - ${issue.message}`).join('\n');
    // Fail fast: a server without a JWT secret or database must not start.
    console.error(`Invalid environment configuration:\n${problems}`);
    process.exit(1);
  }
  return Object.freeze(result.data);
}

/** Settings for this process, checked once at startup. */
export const config = loadConfig(process.env);
