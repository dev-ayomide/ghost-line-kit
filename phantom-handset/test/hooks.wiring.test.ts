import { describe, expect, it } from 'vitest';
import { createDeps } from '../server/wire.ts';
import { ENV, SANDBOX_URL, SECRET, realSetup, smsForm, ussdForm } from './support/hooks-env.ts';

const OWNER = '+13105550100';
const KIN = '+13105551000';

describe('wiring', () => {
  it('a non-sandbox AT_USERNAME gives 503 on all four routes and builds no hooks', async () => {
    const t = realSetup({ ...ENV, AT_USERNAME: 'live-account' });
    expect(t.deps.hooks).toBeUndefined();
    for (const app of ['oja-ghost', 'blackout-line']) {
      expect((await t.post(`/hook/sms/${app}`, smsForm(OWNER, 'HELP'))).status).toBe(503);
      expect((await t.post(`/hook/ussd/${app}`, ussdForm(OWNER, ''))).status).toBe(503);
    }
    expect(t.calls).toHaveLength(0);
  });
  it('a missing AT_USERNAME also gives 503', async () => {
    const t = realSetup({ WEBHOOK_SECRET: SECRET });
    expect((await t.post('/hook/sms/oja-ghost', smsForm(OWNER, 'HELP'))).status).toBe(503);
  });
  it('Blackout Line family invitation over SMS goes through the sandbox fetch to the invited number', async () => {
    const t = realSetup();
    await t.post('/hook/sms/blackout-line', smsForm(OWNER, 'FAMILY NAME Ada'));
    t.calls.length = 0;
    await t.post('/hook/sms/blackout-line', smsForm(OWNER, 'FAMILY ADD 310 555 1000 Mom'));
    const to = t.calls.map((c) => c.body.get('to'));
    expect(to).toContain(KIN);
    for (const c of t.calls) expect(c.url).toBe(SANDBOX_URL);
  });
  it('the same invitation through /api/web sends nothing (the handset records only)', async () => {
    const t = realSetup();
    const web = (text: string) => t.call('POST', '/api/web/blackout-line', {}, { from: '+2340000001234', text });
    await web('FAMILY NAME Ada');
    await web('FAMILY ADD 310 555 1000 Mom');
    expect(t.calls).toHaveLength(0);
  });
  it('without hooks the handset set is unchanged: createDeps still builds two apps', () => {
    const d = createDeps({});
    expect([...d.apps.keys()].sort()).toEqual(['blackout-line', 'oja-ghost']);
    expect(d.hooks).toBeUndefined();
  });
  it('STOP over SMS is honoured: the next message gets no SMS', async () => {
    const t = realSetup();
    await t.post('/hook/sms/oja-ghost', smsForm(OWNER, 'HELP'));
    expect(t.calls.length).toBeGreaterThan(0);
    await t.post('/hook/sms/oja-ghost', smsForm(OWNER, 'STOP'));
    t.calls.length = 0;
    const res = await t.post('/hook/sms/oja-ghost', smsForm(OWNER, 'HELP'));
    expect(res.status).toBe(200);
    expect(t.calls).toHaveLength(0);
  });
  it('the rate limit is per number across channels, and a limited message sends nothing', async () => {
    const t = realSetup();
    const web = '+2340000009999';
    for (let i = 0; i < 10; i++) await t.call('POST', '/api/web/oja-ghost', {}, { from: web, text: 'HELP' });
    const limited = await t.call('POST', '/api/web/oja-ghost', {}, { from: web, text: 'HELP' });
    expect((limited.body as { messages: unknown[] }).messages).toEqual([]);
    // SMS from a number that has used its quota: no fetch call.
    for (let i = 0; i < 10; i++) await t.post('/hook/sms/oja-ghost', smsForm(OWNER, 'HELP'));
    t.calls.length = 0;
    const res = await t.post('/hook/sms/oja-ghost', smsForm(OWNER, 'HELP'));
    expect(res.status).toBe(200);
    expect(t.calls).toHaveLength(0);
  });
  it('replies only ever go to the sender (Oja Ghost, many inputs)', async () => {
    const t = realSetup();
    for (const text of ['HELP', 'price of rice', 'bola owes me 5000', 'remind bola friday', 'reminders']) {
      await t.post('/hook/sms/oja-ghost', smsForm(OWNER, text));
    }
    expect(t.calls.length).toBeGreaterThan(0);
    expect(t.calls.every((c) => c.body.get('to') === OWNER)).toBe(true);
  });
});
