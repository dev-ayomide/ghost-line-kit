/**
 * The line shown when the server says a message was rate limited. The wait comes from the
 * server's config (`limits.rateLimit.windowMs`), never from a number kept in the browser.
 */
import type { HandsetConfig } from '../config/handset-config';

export function rateLimitedMessage(
  errors: Pick<HandsetConfig['copy']['errors'], 'rateLimited' | 'rateLimitedUnknown'>,
  windowMs: number | undefined,
): string {
  if (windowMs === undefined || !Number.isFinite(windowMs) || windowMs <= 0) {
    return errors.rateLimitedUnknown;
  }
  return errors.rateLimited.replace('{seconds}', String(Math.ceil(windowMs / 1000)));
}
