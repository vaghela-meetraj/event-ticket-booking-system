import type { NextFunction, Request, Response } from 'express';
import { type ZodSchema } from 'zod';
import { BadRequestError } from '../errors/app-error';

/**
 * Validates `req.body` against a Zod schema and replaces it with the parsed, stripped output.
 */
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      next(new BadRequestError(issues[0]?.message ?? 'Validation failed', issues));
      return;
    }
    req.body = result.data;
    next();
  };
}
