// Phone number and label validation for family members. Pure.
import { toGsm7 } from './text.ts';

/**
 * E.164 form of a phone number, or `undefined`.
 * `+` then 8 to 15 digits (first digit 1 to 9) is taken as written. Ten US digits whose
 * first digit is 2 to 9, or eleven digits starting with 1, get `+1`. Spaces, dots, dashes
 * and brackets are ignored. Idempotent.
 */
export function normalisePhone(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim();
  if (!/^\+?[\d\s().-]+$/.test(s)) return undefined;
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('+')) return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : undefined;
  if (/^[2-9]\d{9}$/.test(digits)) return `+1${digits}`;
  if (/^1[2-9]\d{9}$/.test(digits)) return `+${digits}`;
  return undefined;
}

/** The last 4 digits of a number. Used to name a person without showing the number. */
export function lastFour(phone: string): string {
  return phone.replace(/\D/g, '').slice(-4);
}

const LABEL_RE = /^[A-Za-z0-9 .'-]{1,20}$/;

/**
 * A label is valid when it is 1 to 20 characters of letters, digits, space, `.`, `'` and `-`
 * and cleaning it (`toGsm7`) changes nothing. A label with a character that would be
 * dropped is rejected, not silently changed.
 */
export function validLabel(s: unknown): boolean {
  if (typeof s !== 'string') return false;
  const t = s.trim();
  return LABEL_RE.test(t) && toGsm7(t) === t;
}
