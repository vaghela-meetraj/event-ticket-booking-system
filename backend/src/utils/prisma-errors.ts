import { Prisma } from '@prisma/client';

/**
 * Checks whether an unknown error is a Prisma known request error matching the given code.
 */
export function isPrismaErrorCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}
