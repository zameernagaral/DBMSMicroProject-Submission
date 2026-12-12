import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({
  path: [
    fileURLToPath(new URL('../../.env', import.meta.url)),
    fileURLToPath(new URL('../../../.env.local', import.meta.url)),
    fileURLToPath(new URL('../../../.env', import.meta.url)),
  ],
});

const placeholder = /changeme|your-|example|dummy|xxx/i;

function isConfigured(value) {
  if (placeholder.test(value)) return false;
  try {
    return !placeholder.test(decodeURIComponent(value));
  } catch {
    return true;
  }
}

const signingSecret = z.string().trim()
  .min(32, 'Use a secret of at least 32 characters')
  .refine(isConfigured, 'Replace the placeholder with a real secret');

const databaseUrl = z.string().trim()
  .regex(/^postgres(?:ql)?:\/\/[^/?#\s][^\s]*$/i, 'Use a PostgreSQL connection URL')
  .refine(isConfigured, 'Replace the placeholder with a real connection URL');

const runtime = z.object({
  DATABASE_URL: databaseUrl,
  DATABASE_URL_UNPOOLED: databaseUrl.optional(),
  READONLY_DATABASE_URL: databaseUrl.optional(),
  SANDBOX_DATABASE_URL: databaseUrl.optional(),
  AUTH_SECRET: signingSecret,
  JWT_SECRET: signingSecret,
  WEBHOOK_SIGNING_SECRET: signingSecret,
  SENTRY_DSN: z.union([z.url().refine(isConfigured, 'Replace the placeholder DSN'), z.literal('')]).optional(),
});

const parsed = runtime.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map(({ path, message }) => `- ${path.join('.')}: ${message}`);
  throw new Error(`Invalid backend environment. Review backend/.env.\n${issues.join('\n')}`);
}

export const env = parsed.data;
