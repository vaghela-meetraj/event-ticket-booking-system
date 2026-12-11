import { z } from 'zod';
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from '../utils/password';

const emailSchema = z
  .string({
    required_error: 'Email is required',
    invalid_type_error: 'Email must be a string',
  })
  .trim()
  .min(1, 'Email cannot be empty')
  .max(254, 'Email must not exceed 254 characters')
  .email('Invalid email format')
  .refine((val) => !/\s/.test(val), 'Email must not contain whitespace');

function buildPasswordSchema(minLength: number) {
  return z
    .string({
      required_error: 'Password is required',
      invalid_type_error: 'Password must be a string',
    })
    .min(1, 'Password cannot be empty')
    .min(minLength, `Password must be at least ${minLength} characters`)
    .refine((val) => !/\s/.test(val), 'Password must not contain whitespace')
    .refine(
      (val) => Buffer.byteLength(val, 'utf8') <= PASSWORD_MAX_BYTES,
      `Password must not exceed ${PASSWORD_MAX_BYTES} UTF-8 bytes`,
    );
}

export const registerSchema = z.object({
  name: z
    .string({
      required_error: 'Name is required',
      invalid_type_error: 'Name must be a string',
    })
    .trim()
    .min(1, 'Name cannot be empty')
    .max(100, 'Name must not exceed 100 characters'),
  email: emailSchema,
  password: buildPasswordSchema(PASSWORD_MIN_LENGTH),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: buildPasswordSchema(1),
});
