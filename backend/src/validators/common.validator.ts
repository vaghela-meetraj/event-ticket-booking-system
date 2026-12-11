import { z } from 'zod';

/**
 * Builds a reusable UUID route-parameter schema for `:id` endpoints.
 */
export function uuidParamSchema(resourceName: string) {
  return z.object({
    id: z.string().uuid(`Invalid ${resourceName} ID format`),
  });
}
