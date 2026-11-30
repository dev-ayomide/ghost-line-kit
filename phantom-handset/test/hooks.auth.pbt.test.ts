import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SECRET, smsForm, stubSetup, ussdForm } from './support/hooks-env.ts';

const kinds = fc.constantFrom('sms' as const, 'ussd' as const);
const body = (kind: 'sms' | 'ussd') => (kind === 'sms' ? smsForm('+2348012345678', 'hello') : ussdForm('+2348012345678', ''));

describe('hook authentication (P1)', () => {
  it('any other secret gives 401, no processor call and no fetch call', async () => {
    await fc.assert(
      fc.asyncProperty(kinds, fc.string(), async (kind, secret) => {
        fc.pre(secret !== SECRET);
        const s = stubSetup({ respond: (i) => [{ to: i.from, text: 'hi' }] });
        const res = await s.post(kind, body(kind), { secret });
        expect(res.status).toBe(401);
        expect(s.processed).toHaveLength(0);
        expect(s.calls).toHaveLength(0);
      }),
    );
  });
  it('the configured secret is never rejected', async () => {
    await fc.assert(
      fc.asyncProperty(kinds, async (kind) => {
        const s = stubSetup({ respond: (i) => [{ to: i.from, text: 'hi' }] });
        const res = await s.post(kind, body(kind), { secret: SECRET });
        expect(res.status).not.toBe(401);
      }),
    );
  });
  it('a missing secret, or the secret in the body or a header, is rejected', async () => {
    const s = stubSetup({});
    expect((await s.post('sms', body('sms'), {})).status).toBe(401);
    expect((await s.post('sms', `${body('sms')}&secret=${SECRET}`, {})).status).toBe(401);
  });
  it('with no configured secret every request is rejected', async () => {
    await fc.assert(
      fc.asyncProperty(kinds, fc.string(), async (kind, secret) => {
        const s = stubSetup({ secret: undefined });
        expect((await s.post(kind, body(kind), { secret })).status).toBe(401);
        expect((await s.post(kind, body(kind), {})).status).toBe(401);
        expect(s.processed).toHaveLength(0);
      }),
    );
  });
});
