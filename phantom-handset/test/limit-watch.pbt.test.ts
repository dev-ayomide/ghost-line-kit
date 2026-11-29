import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LIMIT_EVENTS, watchLimits } from '../server/limit-watch.ts';

const NUM_RUNS = Number(process.env.FC_NUM_RUNS ?? 100);

const eventArb = fc.record(
  {
    event: fc.oneof(fc.constantFrom(...LIMIT_EVENTS), fc.constantFrom('INBOUND', 'REPLIED', 'IGNORED_UNSUBSCRIBED'), fc.string()),
    messageId: fc.string({ minLength: 1, maxLength: 12 }),
    phoneNumber: fc.constant('+2340000001234'),
    messageLength: fc.nat(300),
  },
  { requiredKeys: ['event'] },
);

describe('watchLimits (property)', () => {
  it('forwards every event unchanged and in order, and flags only the two limit codes', () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 40 }), (events) => {
        const seen: unknown[] = [];
        const hits = new Map<string, true>();
        const logger = watchLimits({ info: (e) => void seen.push(e), error: () => {} }, hits);
        for (const e of events) logger.info(e);
        expect(seen).toEqual(events);
        const expected = new Set(
          events
            .filter((e) => e.messageId !== undefined && LIMIT_EVENTS.includes(e.event))
            .map((e) => e.messageId as string),
        );
        expect(new Set(hits.keys())).toEqual(expected);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
