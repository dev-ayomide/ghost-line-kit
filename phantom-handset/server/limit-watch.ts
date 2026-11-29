/**
 * Notices when the kit's rate limiter refuses a message, using only the public SafeLogger
 * (design section 8). The kit logs `RATE_LIMITED` (inbound) and `OUTBOUND_LIMITED` (reply
 * dropped) with the message id. Every event is forwarded unchanged, so logging is the same.
 */
import type { SafeLogger } from '@ghostline/kit';

type LogInfo = Parameters<SafeLogger['info']>[0];
type LogError = Parameters<SafeLogger['error']>[0];

export const LIMIT_EVENTS: readonly string[] = ['RATE_LIMITED', 'OUTBOUND_LIMITED'];

export function watchLimits(inner: SafeLogger, hits: Map<string, true>): SafeLogger {
  return {
    info(event: LogInfo): void {
      if (event.messageId !== undefined && LIMIT_EVENTS.includes(event.event)) {
        hits.set(event.messageId, true);
      }
      inner.info(event);
    },
    error(event: LogError): void {
      inner.error(event);
    },
  };
}
