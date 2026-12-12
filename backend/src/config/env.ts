import dotenv from 'dotenv';

const MIN_JWT_SECRET_BYTES = 32;

if (process.env.NODE_ENV !== 'test') {
  dotenv.config();
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function requireJwtSecret(): string {
  const secret = requireEnv('JWT_SECRET');
  if (Buffer.byteLength(secret, 'utf8') < MIN_JWT_SECRET_BYTES || secret !== secret.trim()) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_JWT_SECRET_BYTES} bytes without leading or trailing whitespace`,
    );
  }
  return secret;
}

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: Number(process.env.PORT ?? 3000),
  DATABASE_URL: requireEnv('DATABASE_URL'),
  JWT_SECRET: requireJwtSecret(),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? '1d',
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
