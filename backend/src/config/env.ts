import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path to the `backend/` directory (parent of `src/`). */
export const BACKEND_ROOT = path.resolve(HERE, '..', '..');

export const NODE_ENV = process.env.NODE_ENV ?? 'development';
export const IS_PRODUCTION = NODE_ENV === 'production';

/**
 * SQLite database location. Defaults to `backend/data/panierfermier.db`.
 * Use `DB_PATH=:memory:` in tests to get a throwaway in-memory database.
 */
export const DB_PATH = process.env.DB_PATH ?? path.join(BACKEND_ROOT, 'data', 'panierfermier.db');

export const PORT = Number(process.env.PORT ?? 3000);

const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me';

const envSecret = process.env.JWT_SECRET;
if (!envSecret && IS_PRODUCTION) {
  throw new Error('JWT_SECRET environment variable is required when NODE_ENV=production');
}
if (!envSecret) {
  console.warn('[config] JWT_SECRET is not set — falling back to an insecure development secret.');
}

export const JWT_SECRET = envSecret ?? DEV_JWT_SECRET;

/** Token lifetime, e.g. `8h`. Must be a valid `jsonwebtoken` duration string. */
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? '8h';

/**
 * Outgoing mail (`C3-F2`, confirmation message option).
 *
 * The channel is entirely optional: without `SMTP_HOST`, `SMTP_USER` and
 * `SMTP_PASSWORD` it is simply not registered, and the in-app bell keeps
 * working. That is deliberate — a missing mail account must never stop a
 * prototype from starting, and no credential belongs in the repository.
 */
export interface SmtpConfig {
  host: string;
  port: number;
  /** `true` for implicit TLS (port 465); `false` for STARTTLS (port 587). */
  secure: boolean;
  user: string;
  password: string;
  from: string;
}

function readSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;

  if (!host || !user || !password) {
    return null;
  }

  return {
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    user,
    password,
    from: process.env.MAIL_FROM ?? user,
  };
}

export const SMTP_CONFIG = readSmtpConfig();

/** True when the confirmation e-mail can actually be sent. */
export const EMAIL_ENABLED = SMTP_CONFIG !== null;
