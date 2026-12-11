import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AuthService } from '../../src/services/auth.service';
import type { IUserRepository, UserRecord } from '../../src/repositories/user.repository';
import { ConflictError, UnauthorizedError } from '../../src/errors/app-error';
import { hashPassword } from '../../src/utils/password';

function createMockUserRepo(): IUserRepository {
  return {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
  };
}

describe('AuthService (Unit)', () => {
  let userRepo: IUserRepository;
  let authService: AuthService;

  beforeEach(() => {
    userRepo = createMockUserRepo();
    authService = new AuthService(userRepo);
  });

  describe('register', () => {
    it('hashes password, trims name, normalizes email, forces USER role, and omits passwordHash', async () => {
      vi.mocked(userRepo.findByEmail).mockResolvedValue(null);
      vi.mocked(userRepo.create).mockImplementation(async (data) => ({
        id: 'u-1',
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role,
        createdAt: new Date('2026-12-12T00:00:00Z'),
        updatedAt: new Date('2026-12-12T00:00:00Z'),
      }));

      const result = await authService.register({
        name: '  Alice Example  ',
        email: '  Alice@Example.COM ',
        password: 'StrongPassword1',
      });

      expect(userRepo.findByEmail).toHaveBeenCalledWith('alice@example.com');
      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Alice Example',
          email: 'alice@example.com',
          role: 'USER',
        }),
      );
      const createCall = vi.mocked(userRepo.create).mock.calls[0][0];
      expect(createCall.passwordHash).not.toBe('StrongPassword1');
      expect(result.user).toEqual({
        id: 'u-1',
        name: 'Alice Example',
        email: 'alice@example.com',
        role: 'USER',
        createdAt: new Date('2026-12-12T00:00:00Z'),
      });
      expect((result.user as Record<string, unknown>).passwordHash).toBeUndefined();
      expect(typeof result.token).toBe('string');
      expect(result.token.length).toBeGreaterThan(20);
    });

    it('never allows privilege escalation even if extra role data is passed', async () => {
      vi.mocked(userRepo.findByEmail).mockResolvedValue(null);
      vi.mocked(userRepo.create).mockImplementation(async (data) => ({
        id: 'u-2',
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));

      const maliciousInput = {
        name: 'Bob',
        email: 'bob@example.com',
        password: 'StrongPassword1',
        role: 'ADMIN',
      } as { name: string; email: string; password: string };

      const result = await authService.register(maliciousInput);

      expect(vi.mocked(userRepo.create).mock.calls[0][0].role).toBe('USER');
      expect(result.user.role).toBe('USER');
    });

    it('throws ConflictError (409) when normalized email already exists', async () => {
      const existing: UserRecord = {
        id: 'u-existing',
        name: 'Existing',
        email: 'alice@example.com',
        passwordHash: 'hash',
        role: 'USER',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      vi.mocked(userRepo.findByEmail).mockResolvedValue(existing);

      await expect(
        authService.register({
          name: 'Alice',
          email: 'ALICE@example.com',
          password: 'StrongPassword1',
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('login', () => {
    it('returns user DTO (without passwordHash) and token for valid case-insensitive email and password', async () => {
      const passwordHash = await hashPassword('MySecretPass1');
      vi.mocked(userRepo.findByEmail).mockResolvedValue({
        id: 'u-1',
        name: 'Alice',
        email: 'alice@example.com',
        passwordHash,
        role: 'USER',
        createdAt: new Date('2026-12-12T00:00:00Z'),
        updatedAt: new Date('2026-12-12T00:00:00Z'),
      });

      const result = await authService.login({
        email: '  ALICE@Example.com ',
        password: 'MySecretPass1',
      });

      expect(userRepo.findByEmail).toHaveBeenCalledWith('alice@example.com');
      expect((result.user as Record<string, unknown>).passwordHash).toBeUndefined();
      expect(result.user.email).toBe('alice@example.com');
      expect(typeof result.token).toBe('string');
    });

    it('throws identical UnauthorizedError (401) for unknown email and wrong password', async () => {
      vi.mocked(userRepo.findByEmail).mockResolvedValueOnce(null);

      let errUnknown: unknown;
      try {
        await authService.login({
          email: 'nobody@example.com',
          password: 'SomePassword1',
        });
      } catch (err) {
        errUnknown = err;
      }

      const passwordHash = await hashPassword('CorrectPass1');
      vi.mocked(userRepo.findByEmail).mockResolvedValueOnce({
        id: 'u-1',
        name: 'Alice',
        email: 'alice@example.com',
        passwordHash,
        role: 'USER',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      let errWrongPass: unknown;
      try {
        await authService.login({
          email: 'alice@example.com',
          password: 'WrongPassword1',
        });
      } catch (err) {
        errWrongPass = err;
      }

      expect(errUnknown).toBeInstanceOf(UnauthorizedError);
      expect(errWrongPass).toBeInstanceOf(UnauthorizedError);
      expect((errUnknown as Error).message).toBe((errWrongPass as Error).message);
    });
  });

  describe('getCurrentUser', () => {
    it('throws UnauthorizedError when user record no longer exists', async () => {
      vi.mocked(userRepo.findById).mockResolvedValue(null);

      await expect(authService.getCurrentUser('deleted-id')).rejects.toBeInstanceOf(
        UnauthorizedError,
      );
    });
  });
});
