import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../../src/middleware/error.middleware';

describe('Error Middleware (Unit)', () => {
  it('returns clean 500 JSON without leaking stack trace on unexpected errors', () => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const res = { status } as unknown as Response;

    errorHandler(new Error('Database connection exploded at secret-host'), {} as Request, res, vi.fn() as NextFunction);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR',
    });
    const payload = json.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.stack).toBeUndefined();
    expect(JSON.stringify(payload)).not.toContain('secret-host');
  });
});
