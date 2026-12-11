import { z } from 'zod';

export const bookingIdParamSchema = z.object({
  id: z.string().uuid('Invalid booking ID format'),
});

export const bookTicketsSchema = z.object({
  tickets: z
    .number({
      required_error: 'tickets is required',
      invalid_type_error: 'tickets must be a number',
    })
    .int('tickets must be a whole number')
    .min(1, 'tickets must be at least 1')
    .max(1_000_000, 'tickets exceeds maximum allowed limit'),
});
