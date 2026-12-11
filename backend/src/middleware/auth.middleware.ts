import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/app-error';
import { verifyAccessToken } from '../utils/jwt';

/**
 * Verifies the Bearer JWT in the Authorization header and populates `req.user`.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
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
    req.user = verifyAccessToken(parts[1]);
    next();
  } catch (error) {
    next(error);
  }
}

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
