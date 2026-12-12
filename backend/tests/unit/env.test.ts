import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

async function startupError(): Promise<string | undefined> {
  try {
    await import('../../src/config/env');
  } catch (error) {
    if (error instanceof Error) return error.message;
    throw error;
  }
}

describe('JWT signing secret configuration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/unused_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('rejects an %s JWT_SECRET at startup', async (_label, value) => {
    vi.stubEnv('JWT_SECRET', value);

    expect(await startupError()).toBe('Missing required environment variable: JWT_SECRET');
  });

  it.each([
    ['whitespace only', ' '.repeat(32)],
    ['shorter than 32 bytes', 'a'.repeat(31)],
    ['padded with whitespace', ' ' + 'a'.repeat(32)],
  ])('rejects a JWT_SECRET that is %s', async (_label, value) => {
    vi.stubEnv('JWT_SECRET', value);

    expect(await startupError()).toBe(
      'JWT_SECRET must be at least 32 bytes without leading or trailing whitespace',
    );
  });

  it('uses a configured secret unchanged at the 32-byte boundary', async () => {
    const secret = randomBytes(24).toString('base64url');
    vi.stubEnv('JWT_SECRET', secret);

    const { env } = await import('../../src/config/env');

    expect(env.JWT_SECRET === secret).toBe(true);
  });
});
