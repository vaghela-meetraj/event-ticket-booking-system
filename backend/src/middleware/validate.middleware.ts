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

function runSchemaValidation<T>(
  schema: ZodTypeAny,
  value: unknown,
  next: NextFunction,
  assign: (parsed: T) => void,
): void {
  const result = schema.safeParse(value);
  if (!result.success) {
    next(toValidationError(result.error));
    return;
  }
  assign(result.data as T);
  next();
}

/**
 * Validates `req.body` against a Zod schema and replaces it with the parsed, stripped output.
 */
export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    runSchemaValidation(schema, req.body, next, (parsed) => {
      req.body = parsed;
    });
  };
}

/**
 * Validates `req.params` against a Zod schema.
 */
export function validateParams(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    runSchemaValidation<Request['params']>(schema, req.params, next, (parsed) => {
      req.params = parsed;
    });
  };
}

/**
 * Validates `req.query` against a Zod schema and stores parsed values on `res.locals.validatedQuery`
 * (avoiding Express 5's read-only `req.query` getter).
 */
export function validateQuery(schema: ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction): void => {
    runSchemaValidation(schema, req.query, next, (parsed) => {
      res.locals.validatedQuery = parsed;
    });
  };
}
