import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError } from '../../src/errors/app-error';
import { createRequireAuth, requireAdmin, requireAuth } from '../../src/middleware/auth.middleware';
import type { IUserRepository } from '../../src/repositories/user.repository';
import { signAccessToken } from '../../src/utils/jwt';

function createReq(authHeader?: string): Partial<Request> {
  return {
    headers: authHeader !== undefined ? { authorization: authHeader } : {},
  };
}

describe('Auth & Role Middleware (Unit)', () => {
  describe('requireAuth', () => {
    it('attaches req.user and calls next() for a valid Bearer token', () => {
      const token = signAccessToken({
        userId: 'user-1',
        email: 'alice@example.com',
        role: 'USER',
      });
      const req = createReq(`Bearer ${token}`) as Request;
      const next = vi.fn() as NextFunction;

      requireAuth(req, {} as Response, next);

      expect(req.user).toEqual({
        userId: 'user-1',
        email: 'alice@example.com',
        role: 'USER',
      });
      expect(next).toHaveBeenCalledWith();
    });

    it('passes UnauthorizedError (401) when Authorization header is missing', () => {
      const req = createReq(undefined) as Request;
      const next = vi.fn();

      requireAuth(req, {} as Response, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    });

    it('passes UnauthorizedError (401) for non-Bearer or empty Bearer schemes', () => {
      for (const header of ['Basic dXNlcjpwYXNz', 'Bearer ', 'Bearer', 'InvalidToken']) {
        const req = createReq(header) as Request;
        const next = vi.fn();

        requireAuth(req, {} as Response, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
      }
    });

    it('passes UnauthorizedError (401) for invalid or expired tokens', () => {
      const expired = signAccessToken(
        { userId: 'u1', email: 'a@b.com', role: 'USER' },
        '-5s',
      );
      for (const header of [`Bearer ${expired}`, 'Bearer invalid.jwt.token']) {
        const req = createReq(header) as Request;
        const next = vi.fn();

        requireAuth(req, {} as Response, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
      }
    });
  });

  describe('requireAdmin', () => {
    it('calls next() when req.user.role is ADMIN', () => {
      const req = {
        user: { userId: 'admin-1', email: 'admin@example.com', role: 'ADMIN' },
      } as Request;
      const next = vi.fn();

      requireAdmin(req, {} as Response, next);

      expect(next).toHaveBeenCalledWith();
    });

    it('passes ForbiddenError (403) when req.user.role is USER', () => {
      const req = {
        user: { userId: 'user-1', email: 'user@example.com', role: 'USER' },
      } as Request;
      const next = vi.fn();

      requireAdmin(req, {} as Response, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
    });

    it('passes UnauthorizedError (401) when req.user is missing', () => {
      const req = {} as Request;
      const next = vi.fn();

      requireAdmin(req, {} as Response, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    });
  });

  describe('createRequireAuth (live user & role check)', () => {
    it('rejects with UnauthorizedError (401) when token user no longer exists in repository', async () => {
      const token = signAccessToken({
        userId: 'deleted-user',
        email: 'deleted@example.com',
        role: 'USER',
      });
      const repo = {
        findByEmail: vi.fn(),
        findById: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
      } as IUserRepository;

      const middleware = createRequireAuth(repo);
      const req = createReq(`Bearer ${token}`) as Request;
      const next = vi.fn();

      await middleware(req, {} as Response, next);

      expect(repo.findById).toHaveBeenCalledWith('deleted-user');
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    });

    it('uses live database role (enforcing demotions immediately) rather than stale token role', async () => {
      const staleAdminToken = signAccessToken({
        userId: 'demoted-1',
        email: 'demoted@example.com',
        role: 'ADMIN',
      });
      const repo = {
        findByEmail: vi.fn(),
        findById: vi.fn().mockResolvedValue({
          id: 'demoted-1',
          name: 'Demoted',
          email: 'demoted@example.com',
          passwordHash: 'hash',
          role: 'USER',
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
        create: vi.fn(),
      } as IUserRepository;

      const middleware = createRequireAuth(repo);
      const req = createReq(`Bearer ${staleAdminToken}`) as Request;
      const next = vi.fn();

      await middleware(req, {} as Response, next);

      expect(next).toHaveBeenCalledWith();
      expect(req.user?.role).toBe('USER');
    });
  });
});
