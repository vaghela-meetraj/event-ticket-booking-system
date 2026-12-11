import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/utils/password';
import { signAccessToken, verifyAccessToken } from '../../src/utils/jwt';

describe('Auth Utilities (Password & JWT)', () => {
  describe('Password hashing & verification', () => {
    it('hashes a password into a bcrypt digest distinct from plaintext', async () => {
      const hash = await hashPassword('StrongPass123!');

      expect(hash).not.toBe('StrongPass123!');
      expect(hash.startsWith('$2')).toBe(true);
    });

    it('produces unique salts/hashes for identical passwords', async () => {
      const hash1 = await hashPassword('SamePassword1');
      const hash2 = await hashPassword('SamePassword1');

      expect(hash1).not.toBe(hash2);
    });

    it('rejects passwords exceeding 72 UTF-8 bytes (including multi-byte Unicode)', async () => {
      const ascii73 = 'a'.repeat(73);
      // 19 4-byte emojis = 76 UTF-8 bytes even though .length is 19
      const unicode76Bytes = '🔐'.repeat(19);

      await expect(hashPassword(ascii73)).rejects.toThrow();
      await expect(hashPassword(unicode76Bytes)).rejects.toThrow();
    });

    it('rejects passwords containing whitespace', async () => {
      await expect(hashPassword('pass word1')).rejects.toThrow();
      await expect(hashPassword(' password1')).rejects.toThrow();
      await expect(hashPassword('password1\t')).rejects.toThrow();
    });

    it('accepts exact boundary passwords of 8 and 72 UTF-8 bytes', async () => {
      const minPass = 'a'.repeat(8);
      const maxPass = 'b'.repeat(72);

      const minHash = await hashPassword(minPass);
      const maxHash = await hashPassword(maxPass);

      expect(await verifyPassword(minPass, minHash)).toBe(true);
      expect(await verifyPassword(maxPass, maxHash)).toBe(true);
    });

    it('verifies matching passwords and rejects mismatched or empty inputs', async () => {
      const hash = await hashPassword('CorrectHorse9');

      expect(await verifyPassword('CorrectHorse9', hash)).toBe(true);
      expect(await verifyPassword('WrongHorse9', hash)).toBe(false);
      expect(await verifyPassword('', hash)).toBe(false);
      expect(await verifyPassword('CorrectHorse9', '')).toBe(false);
    });
  });

  describe('JWT signing & verification', () => {
    it('round-trips minimal user claims without exposing extra sensitive fields', () => {
      const token = signAccessToken({
        userId: 'user-123',
        email: 'alice@example.com',
        role: 'USER',
      });

      const decoded = verifyAccessToken(token);

      expect(decoded.userId).toBe('user-123');
      expect(decoded.email).toBe('alice@example.com');
      expect(decoded.role).toBe('USER');
      expect((decoded as Record<string, unknown>).passwordHash).toBeUndefined();
    });

    it('rejects tampered or malformed tokens', () => {
      const token = signAccessToken({
        userId: 'user-123',
        email: 'alice@example.com',
        role: 'USER',
      });
      const tampered = `${token.slice(0, -4)}xxxx`;

      expect(() => verifyAccessToken(tampered)).toThrow();
      expect(() => verifyAccessToken('not-a-jwt')).toThrow();
    });

    it('rejects expired tokens', () => {
      const expiredToken = signAccessToken(
        {
          userId: 'user-123',
          email: 'alice@example.com',
          role: 'USER',
        },
        '-10s',
      );

      expect(() => verifyAccessToken(expiredToken)).toThrow();
    });
  });
});
