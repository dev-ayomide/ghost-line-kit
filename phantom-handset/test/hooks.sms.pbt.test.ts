import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { globalFetchCalls } from './support/no-network.ts';
import { SANDBOX_URL, SECRET, smsForm, stubSetup } from './support/hooks-env.ts';

const phone = fc.stringMatching(/^\+234[0-9]{10}$/);

describe('inbound SMS hook', () => {
  it('P3: n processor messages give n sandbox fetch calls, each to the sender', async () => {
    await fc.assert(
      fc.asyncProperty(phone, fc.string({ maxLength: 60 }), fc.integer({ min: 0, max: 3 }), async (from, text, n) => {
        const s = stubSetup({ respond: (i) => Array.from({ length: n }, (_, k) => ({ to: i.from, text: `reply ${k}` })) });
        const res = await s.post('sms', smsForm(from, text), { secret: SECRET });
        expect(res.status).toBe(200);
        expect(res.body).toBe('');
        expect(s.calls).toHaveLength(n);
        for (const c of s.calls) {
          expect(c.url).toBe(SANDBOX_URL);
          expect(c.body.get('to')).toBe(from);
          expect(c.body.get('username')).toBe('sandbox');
        }
      }),
    );
  });
  it('P6: the global fetch is never used', async () => {
    await fc.assert(
      fc.asyncProperty(phone, fc.string({ maxLength: 40 }), async (from, text) => {
        const s = stubSetup({ respond: (i) => [{ to: i.from, text: 'ok' }] });
        await s.post('sms', smsForm(from, text), { secret: SECRET });
      }),
    );
    expect(globalFetchCalls).toHaveLength(0);
  });
  // Edge case from reasoning, not found by a property test.
  it('edge case: answers 200 even when sending fails', async () => {
    const s = stubSetup({ failSend: true, respond: (i) => [{ to: i.from, text: 'ok' }] });
    const res = await s.post('sms', smsForm('+2348012345678', 'hi'), { secret: SECRET });
    expect(res.status).toBe(200);
    expect(s.calls).toHaveLength(1);
  });
});
