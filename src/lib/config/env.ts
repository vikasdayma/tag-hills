import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters for security'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.string().default('http://localhost:3000'),
  // Optional integrations — not required for core functionality
  REDIS_URL: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.string().optional(),
  NEXT_PUBLIC_WS_URL: z.string().optional(),
  WS_PORT: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let _env: Env | undefined;

/**
 * Returns the validated environment configuration.
 * Throws at startup if required env vars are missing.
 * Cached after first call for performance.
 */
export function getEnv(): Env {
  if (_env) return _env;
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues.map(i => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`[Config] Invalid environment variables:\n${issues}`);
  }
  _env = result.data;
  return _env;
}

// Legacy export for backward compat — validated lazily
export const env = new Proxy({} as Env, {
  get(_target, prop: string) {
    return getEnv()[prop as keyof Env];
  },
});
