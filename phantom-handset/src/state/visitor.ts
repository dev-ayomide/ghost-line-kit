/**
 * A random fake sender number for each browser, so visitors on the public demo do not share one
 * debt book and one conversation. Pure helpers: the browser storage and the random source are
 * passed in, so tests need neither a browser nor real randomness.
 *
 * The number is made up and belongs to nobody: `+2340` then 9 digits (the same range the demo
 * server accepts, and a range Nigerian numbers never use, because they have no 0 after +234).
 * It is kept in `localStorage`, so a returning visitor keeps their own book. Live mode sends it
 * instead of the built-in fake number. Scripted mode never uses it: scripted replays are recorded
 * for the built-in number and must stay the same.
 */
import type { SendRequest } from '../../shared/api';

/** The range the demo server accepts. */
export const VISITOR_NUMBER_RE = /^\+2340\d{9}$/;

const STORAGE_KEY = 'phantom-handset:fake-number';

/** The part of `Storage` this module uses. */
export interface VisitorStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Returns one digit, 0 to 9. */
export type DigitSource = () => number;

/** A uniform digit from the browser's secure random source (rejection sampling, so no modulo bias). */
export const cryptoDigit: DigitSource = () => {
  const bytes = new Uint8Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(bytes);
    const b = bytes[0] ?? 0;
    if (b < 250) return b % 10;
  }
};

const asDigit = (n: number): number => (Number.isFinite(n) ? ((Math.trunc(n) % 10) + 10) % 10 : 0);

/**
 * `+2340` and 9 digits from `digit`. Never equals `avoid` (the built-in demo number, which has a
 * seeded sample book). Whatever the source returns, the result is a valid number.
 */
export function generateVisitorNumber(digit: DigitSource, avoid: string): string {
  let tail = '';
  for (let i = 0; i < 9; i += 1) tail += String(asDigit(digit()));
  let number = `+2340${tail}`;
  if (number === avoid) number = `+2340${tail.slice(0, 8)}${(Number(tail[8]) + 1) % 10}`;
  return number;
}

/**
 * This browser's number: the stored one when it is valid, otherwise a new one that is stored.
 * Storage that is missing or throws (private mode, blocked cookies) gives a number for this page
 * only. Never throws.
 */
export function loadVisitorNumber(
  storage: VisitorStorage | undefined,
  digit: DigitSource,
  avoid: string,
): string {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    if (typeof saved === 'string' && VISITOR_NUMBER_RE.test(saved) && saved !== avoid) return saved;
  } catch {
    // Unreadable storage: make a new number below.
  }
  const fresh = generateVisitorNumber(digit, avoid);
  try {
    storage?.setItem(STORAGE_KEY, fresh);
  } catch {
    // Unwritable storage: the number lasts for this page only.
  }
  return fresh;
}

/** The browser's `localStorage`, or undefined when there is none or it is blocked. */
export function browserStorage(): VisitorStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** For live mode: sends the visitor's number in place of the built-in one. Nothing else changes. */
export function withVisitor(visitor: string): (request: SendRequest) => SendRequest {
  return (request) => ({ ...request, from: visitor });
}
