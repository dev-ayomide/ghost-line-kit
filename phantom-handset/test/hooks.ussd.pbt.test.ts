import fc from 'fast-check';
import { LIMITS } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { SECRET, realSetup, smsForm, stubSetup, ussdForm } from './support/hooks-env.ts';

const phone = fc.stringMatching(/^\+234[0-9]{10}$/);
const output = fc.array(
  fc.record({ to: fc.constant('x'), text: fc.string({ maxLength: LIMITS.ussd.screenHardCap + 20 }), endSession: fc.boolean() }),
  { maxLength: 2 },
);

describe('USSD hook, first dial', () => {
  // Edge case, not found by a property test: found on the live Lambda (2026-11-30), where an empty first text got "did not get that".
  it.each(['oja-ghost', 'blackout-line'])('edge case: an empty first request opens the menu for %s', async (app) => {
    const t = realSetup();
    const res = await t.post(`/hook/ussd/${app}`, ussdForm('+2348012345678', ''));
    expect(res.status).toBe(200);
    const body = res.body as string;
    expect(body).toMatch(/^CON /);
    expect(body).not.toMatch(/did not get that|Sorry/i);
    expect(t.calls).toHaveLength(0);
  });
  it('hands the processor MENU for empty text, and the last choice for chained text', async () => {
    const s = stubSetup({ respond: () => [{ to: 'x', text: 'ok' }] });
    await s.post('ussd', ussdForm('+2348012345678', ''), { secret: SECRET });
    await s.post('ussd', ussdForm('+2348012345678', '1*2'), { secret: SECRET });
    await s.post('ussd', ussdForm('+2348012345678', '1'), { secret: SECRET });
    expect(s.processed.map((p) => p.text)).toEqual(['MENU', '2', '1']);
  });
  it('edge case: only USSD is changed, an empty SMS text still goes through as it is', async () => {
    const s = stubSetup({ respond: () => [] });
    await s.post('sms', smsForm('+2348012345678', ''), { secret: SECRET });
    expect(s.processed[0]?.text).toBe('');
  });
});

describe('USSD hook', () => {
  it('P4: the body always starts with CON or END, fits the cap, and is plain text', async () => {
    await fc.assert(
      fc.asyncProperty(phone, fc.string({ maxLength: 30 }), output, async (from, text, out) => {
        const s = stubSetup({ respond: () => out });
        const res = await s.post('ussd', ussdForm(from, text), { secret: SECRET });
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toContain('text/plain');
        const b = res.body as string;
        expect(typeof b).toBe('string');
        expect(/^(CON|END) /.test(b)).toBe(true);
        expect(b.length).toBeLessThanOrEqual(LIMITS.ussd.screenHardCap + 4);
        expect(s.calls).toHaveLength(0);
      }),
    );
  });
  it('passes the AT session id and the latest input to the processor', async () => {
    const s = stubSetup({ respond: () => [{ to: 'x', text: 'ok' }] });
    await s.post('ussd', ussdForm('+2348012345678', '1*2*3', 'ATUid_9'), { secret: SECRET });
    expect(s.processed[0]).toMatchObject({ channel: 'ussd', sessionId: 'ATUid_9', text: '3' });
  });
  // Edge case from reasoning, not found by a property test: no processor output must not leave an empty body.
  it('edge case: an empty processor output ends the session with a short line', async () => {
    const s = stubSetup({ respond: () => [] });
    const res = await s.post('ussd', ussdForm('+2348012345678', ''), { secret: SECRET });
    expect(res.body).toBe('END Too many messages. Wait and try again.');
  });
});
