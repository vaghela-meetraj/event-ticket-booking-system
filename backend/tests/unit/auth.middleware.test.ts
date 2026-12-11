import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError } from '../../src/errors/app-error';
import { requireAdmin, requireAuth } from '../../src/middleware/auth.middleware';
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
});
