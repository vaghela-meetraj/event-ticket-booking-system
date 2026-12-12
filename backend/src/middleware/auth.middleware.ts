import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/app-error';
import type { IUserRepository } from '../repositories/user.repository';
import { verifyAccessToken } from '../utils/jwt';

/**
 * Creates a Bearer JWT authentication guard. When `userRepository` is supplied,
 * also verifies the user still exists in storage and refreshes `req.user.role` from DB.
 */
export function createRequireAuth(userRepository?: IUserRepository): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      next(new UnauthorizedError('Authentication token is required'));
      return;
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
      next(new UnauthorizedError('Authorization header must use Bearer token format'));
      return;
    }

    try {
      const claims = verifyAccessToken(parts[1]);
      if (userRepository) {
        const user = await userRepository.findById(claims.userId);
        if (!user) {
          next(new UnauthorizedError('User account no longer exists'));
          return;
        }
        req.user = {
          userId: user.id,
          email: user.email,
          role: user.role,
        };
      } else {
        req.user = claims;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Stateless Bearer JWT guard (for unit tests and standalone router usage without DB lookup).
 */
export const requireAuth = createRequireAuth();

/**
 * Extracts the authenticated userId from `req.user`, throwing 401 if missing.
 */
export function getAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user.userId;
}

/**
 * Enforces that the authenticated caller holds the ADMIN role.
 */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  if (req.user.role !== 'ADMIN') {
    next(new ForbiddenError('Admin access required'));
    return;
  }

  next();
}
