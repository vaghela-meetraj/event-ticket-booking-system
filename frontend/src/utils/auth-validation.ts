const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const utf8Encoder = new TextEncoder();

export function validateEmailField(rawEmail: string): string | null {
  const email = rawEmail.trim();
  if (!email || email.length > 254 || /\s/.test(email) || !EMAIL_REGEX.test(email)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePasswordField(password: string, requireMinLength: boolean): string | null {
  if (!password) {
    return 'Password cannot be empty.';
  }
  if (/\s/.test(password)) {
    return 'Password must not contain whitespace.';
  }
  if (requireMinLength && password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (utf8Encoder.encode(password).length > 72) {
    return 'Password must not exceed 72 UTF-8 bytes.';
  }
  return null;
}

export function validateNameField(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return 'Name cannot be empty.';
  }
  if (trimmed.length > 100) {
    return 'Name must not exceed 100 characters.';
  }
  return null;
}
