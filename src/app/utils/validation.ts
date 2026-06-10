
export const DNSC_DOMAIN = '@dnsc.edu.ph';

/**
 * Returns true only when the email ends with the official DNSC domain.
 * Comparison is case-insensitive.
 */
export function isDnscEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(DNSC_DOMAIN);
}

export const DNSC_EMAIL_ERROR =
  'Invalid credentials. Only DNSC institutional email accounts (@dnsc.edu.ph) are allowed.';
