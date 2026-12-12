import { z } from 'zod';
import { uuidParamSchema } from './common.validator';

export const MAX_SEATS_CAPACITY = 1_000_000;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const nonEmptyTrimmedString = (label: string, max: number) =>
  z
    .string({
      required_error: `${label} is required`,
      invalid_type_error: `${label} must be a string`,
    })
    .trim()
    .min(1, `${label} cannot be empty`)
    .max(max, `${label} must not exceed ${max} characters`);

const eventCodeSchema = nonEmptyTrimmedString('eventCode', 50).refine(
  (val) => !/\s/.test(val),
  'eventCode must not contain whitespace',
);

const ticketPriceSchema = z
  .number({
    required_error: 'ticketPrice is required',
    invalid_type_error: 'ticketPrice must be a number',
  })
  .finite('ticketPrice must be a valid number')
  .min(0, 'ticketPrice cannot be negative')
  .max(1_000_000, 'ticketPrice exceeds maximum allowed value')
  .refine(
    (val) => Math.abs(Math.round(val * 100) - val * 100) < 1e-6,
    'ticketPrice can have at most 2 decimal places',
  );

const seatsCountSchema = (label: string, min: number) =>
  z
    .number({
      required_error: `${label} is required`,
      invalid_type_error: `${label} must be a number`,
    })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(MAX_SEATS_CAPACITY, `${label} exceeds maximum allowed capacity`);

const isoDateTimeSchema = z
  .string({
    required_error: 'dateTime is required',
    invalid_type_error: 'dateTime must be an ISO-8601 string',
  })
  .trim()
  .min(1, 'dateTime cannot be empty')
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid dateTime format')
  .transform((val) => new Date(val));

function parseQueryDate(raw: string, boundary: 'start' | 'end'): Date {
  if (DATE_ONLY_REGEX.test(raw)) {
    return new Date(`${raw}T${boundary === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`);
  }
  return new Date(raw);
}

const optionalQueryString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((val) => (val === '' ? undefined : val));

const optionalQueryNumber = (label: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === '') {
        return undefined;
      }
      const parsed = Number(val);
      if (!Number.isFinite(parsed) || parsed < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be a non-negative number`,
        });
        return z.NEVER;
      }
      return parsed;
    });

const optionalQueryDate = (label: string, boundary: 'start' | 'end') =>
  z
    .string()
    .trim()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === '') {
        return undefined;
      }
      const parsed = parseQueryDate(val, boundary);
      if (Number.isNaN(parsed.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be a valid date`,
        });
        return z.NEVER;
      }
      return parsed;
    });

export const eventIdParamSchema = uuidParamSchema('event');

export const createEventSchema = z.object({
  eventCode: eventCodeSchema,
  name: nonEmptyTrimmedString('name', 150),
  venue: nonEmptyTrimmedString('venue', 150),
  category: nonEmptyTrimmedString('category', 50),
  dateTime: isoDateTimeSchema,
  ticketPrice: ticketPriceSchema,
  seatsAvailable: seatsCountSchema('seatsAvailable', 0),
});

export const updateEventSchema = z
  .object({
    eventCode: eventCodeSchema.optional(),
    name: nonEmptyTrimmedString('name', 150).optional(),
    venue: nonEmptyTrimmedString('venue', 150).optional(),
    category: nonEmptyTrimmedString('category', 50).optional(),
    dateTime: isoDateTimeSchema.optional(),
    ticketPrice: ticketPriceSchema.optional(),
    totalCapacity: seatsCountSchema('totalCapacity', 0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listEventsQuerySchema = z.object({
  includePast: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
});

export const searchEventsQuerySchema = z
  .object({
    name: optionalQueryString(150),
    venue: optionalQueryString(150),
    category: optionalQueryString(50),
    startDate: optionalQueryDate('startDate', 'start'),
    endDate: optionalQueryDate('endDate', 'end'),
    minPrice: optionalQueryNumber('minPrice'),
    maxPrice: optionalQueryNumber('maxPrice'),
  })
  .refine(
    (q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice,
    { message: 'minPrice cannot be greater than maxPrice' },
  )
  .refine(
    (q) =>
      q.startDate === undefined ||
      q.endDate === undefined ||
      q.startDate.getTime() <= q.endDate.getTime(),
    { message: 'startDate cannot be after endDate' },
  );

export const addSeatsSchema = z.object({
  seats: seatsCountSchema('seats', 1),
});
