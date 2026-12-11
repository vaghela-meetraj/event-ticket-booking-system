import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { UnauthorizedError } from '../errors/app-error';

export type UserRole = 'USER' | 'ADMIN';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

/**
 * Signs a stateless JWT containing only minimal identity and role claims.
 */
export function signAccessToken(
  payload: AuthTokenPayload,
  expiresIn: SignOptions['expiresIn'] = env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
): string {
  const claims: AuthTokenPayload = {
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
  };
  return jwt.sign(claims, env.JWT_SECRET, { expiresIn });
}

/**
 * Verifies a JWT signature and expiry and extracts typed user claims.
 */
export function verifyAccessToken(token: string): AuthTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.userId !== 'string' ||
      typeof decoded.email !== 'string' ||
      (decoded.role !== 'USER' && decoded.role !== 'ADMIN')
    ) {
      throw new UnauthorizedError('Invalid token payload');
    }

    return {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      throw error;
    }
    throw new UnauthorizedError('Invalid or expired token');
  }
}
