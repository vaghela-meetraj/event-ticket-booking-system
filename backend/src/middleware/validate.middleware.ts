import type { NextFunction, Request, Response } from 'express';
import { type ZodTypeAny } from 'zod';
import { BadRequestError } from '../errors/app-error';

function toValidationError(error: { issues: Array<{ path: (string | number)[]; message: string }> }) {
  const issues = error.issues.map((issue) => ({
    field: issue.path.join('.') || 'input',
    message: issue.message,
  }));
  return new BadRequestError(issues[0]?.message ?? 'Validation failed', issues);
}

/**
 * Validates `req.body` against a Zod schema and replaces it with the parsed, stripped output.
 */
export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(toValidationError(result.error));
      return;
    }
    req.body = result.data;
    next();
  };
}

/**
 * Validates `req.params` against a Zod schema.
 */
export function validateParams(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(toValidationError(result.error));
      return;
    }
    req.params = result.data as Request['params'];
    next();
  };
}

/**
 * Validates `req.query` against a Zod schema and stores parsed values on `res.locals.validatedQuery`
 * (avoiding Express 5's read-only `req.query` getter).
 */
export function validateQuery(schema: ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(toValidationError(result.error));
      return;
    }
    res.locals.validatedQuery = result.data;
    next();
  };
}
