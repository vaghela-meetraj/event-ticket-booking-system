import bcrypt from 'bcrypt';
import { BadRequestError } from '../errors/app-error';

const BCRYPT_ROUNDS = 10;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

/**
 * Validates password constraints before hashing so bcrypt's 72-byte limit is never silently truncated.
 */
export function assertValidPasswordFormat(password: string): void {
  if (!password || /\s/.test(password)) {
    throw new BadRequestError('Password must not be empty or contain whitespace');
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new BadRequestError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long`);
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new BadRequestError(`Password must not exceed ${PASSWORD_MAX_BYTES} UTF-8 bytes`);
  }
}

/**
 * Hashes a validated plaintext password using bcrypt.
 */
export async function hashPassword(password: string): Promise<string> {
  assertValidPasswordFormat(password);
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash safely.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) {
    return false;
  }
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}
