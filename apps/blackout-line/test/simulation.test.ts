// P4 (required): while Simulation is on, every reply carries the marker, nothing reaches family,
// and the network function is never called.
import { detectEncoding, LIMITS, TestClock } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { blackoutConfig } from '../src/app.config.ts';
import { createBlackoutLine } from '../src/index.ts';
import { keys } from '../src/keys.ts';
import { FakeSms, FaultyStore, fakeFetch, recordingLogger, say, START_MS } from './helpers.ts';

const OWNER = '+12025550123';
const MOM = '+13105550188';
const SMS_START = 'SIMULATION ONLY.';
const SMS_END = 'Not real. Send SIMULATE OFF to end.';
const USSD_START = 'SIMULATION ONLY\n';

/** A message for each intent, so a new intent without a line here fails the coverage check. */
const MESSAGE_FOR_INTENT: Record<string, string> = {
  menu: 'MENU',
  alerts: '77002',
  next: 'NEXT',
  shelter: 'SHELTER',
  checkin_ok: 'OK',
  checkin_help: 'HELP',
  family: 'FAMILY LIST',
  simulate: 'SIMULATE',
  yes: 'YES',
  no: 'NO',
  choice: '1',
  freetext: 'what is this',
};

function build() {
  const store = new FaultyStore();
  const clock = new TestClock(START_MS);
  const sms = new FakeSms();
  const fetch = fakeFetch();
  const app = createBlackoutLine({ store, clock, sms, fetchAlerts: fetch.fn, demo: false, logger: recordingLogger() });
  return { store, clock, sms, fetch, app };
}

/** A family with one confirmed member, as the kit leaves it after the member's first message (YES). */
async function withFamily(b: ReturnType<typeof build>) {
  await say(b.app, 'FAMILY ADD 310 555 0188 Mom', 'sms', OWNER);
  await b.store.write(`user:${MOM}`, { subscribed: true });
  await say(b.app, 'YES', 'sms', MOM);
}

function expectMarked(reply: string, channel: 'sms' | 'ussd'): void {
  expect(detectEncoding(reply)).toBe('GSM-7');
  if (channel === 'sms') {
    expect(reply.startsWith(SMS_START)).toBe(true);
    expect(reply.endsWith(SMS_END)).toBe(true);
  } else {
    expect(reply.startsWith(USSD_START)).toBe(true);
    expect(reply.length).toBeLessThanOrEqual(LIMITS.ussd.screenSoftTarget);
  }
}

describe('P4: the Simulation marker', () => {
  it('has a test message for every intent', () => {
    const { app } = build();
    expect(Object.keys(MESSAGE_FOR_INTENT).sort()).toEqual([...app.intentNames].sort());
  });

  it.each(['sms', 'ussd'] as const)('every intent gets a marked reply on %s', async (channel) => {
    const b = build();
    await withFamily(b);
    const baseline = b.sms.sent.length;
    let n = 0;
    for (const [intent, text] of Object.entries(MESSAGE_FOR_INTENT)) {
      // A fresh person for each intent, so flows do not leak from one step to the next.
      const phone = `+1202555${String(1000 + n++)}`;
      expectMarked(await say(b.app, 'SIMULATE', channel, phone), channel);
      const reply = await say(b.app, text, channel, phone);
      expect(reply, `intent ${intent}`).toContain('SIMULATION ONLY');
      expectMarked(reply, channel);
    }
    // The family owner too, with a family: the check-ins are previews.
    expectMarked(await say(b.app, 'SIMULATE', channel, OWNER), channel);
    for (const text of ['OK', 'HELP', 'MENU', '77002', 'SHELTER', 'FAMILY LIST']) {
      expectMarked(await say(b.app, text, channel, OWNER), channel);
    }
    expect(b.fetch.calls).toHaveLength(0);
    expect(b.sms.sent).toHaveLength(baseline);
  });

  it('a USSD check-in asks for confirmation, and the confirmed result is a marked preview', async () => {
    const b = build();
    await withFamily(b);
    const baseline = b.sms.calls.length;
    await say(b.app, 'SIMULATE', 'ussd', OWNER);
    const confirm = await say(b.app, 'OK', 'ussd', OWNER);
    expectMarked(confirm, 'ussd');
    expect(confirm).toContain('1 Send');
    expect(confirm).toContain('2 Cancel');
    const done = await say(b.app, '1', 'ussd', OWNER);
    expectMarked(done, 'ussd');
    expect(done).toContain('Would send to 1 people. Nothing was sent.');
    expect(b.sms.calls).toHaveLength(baseline);
  });

  it('OK and HELP show who would have been sent the message, and send nothing', async () => {
    const b = build();
    await withFamily(b);
    const baseline = b.sms.calls.length;
    await say(b.app, 'SIMULATE', 'sms', OWNER);
    const ok = await say(b.app, 'OK', 'sms', OWNER);
    const help = await say(b.app, 'HELP', 'sms', OWNER);
    expect(ok).toContain('Would send to Mom. Nothing was sent.');
    expect(help).toContain('If you are in danger call 911.');
    expect(help).toContain('Would send to Mom. Nothing was sent.');
    expectMarked(ok, 'sms');
    expectMarked(help, 'sms');
    expect(b.sms.calls).toHaveLength(baseline);
  });

  it('alerts and shelters come from the fictional storm, never from the network', async () => {
    const b = build();
    await say(b.app, 'SIMULATE', 'sms', OWNER);
    const alerts = await say(b.app, '77002', 'sms', OWNER);
    expect(alerts).toContain('Source: SIMULATION, not a real alert.');
    expect(alerts).toContain('Follow official instructions.');
    const shelter = await say(b.app, 'SHELTER', 'sms', OWNER);
    expect(shelter).toContain('DEMO shelter list, not real.');
    // A ZIP outside the table still works in Simulation: the storm is the same.
    expect(await say(b.app, '99999', 'sms', OWNER)).toContain('Source: SIMULATION');
    expect(b.fetch.calls).toHaveLength(0);
  });

  it('FAMILY ADD is refused in Simulation and invites nobody', async () => {
    const b = build();
    await say(b.app, 'SIMULATE', 'sms', OWNER);
    const reply = await say(b.app, 'FAMILY ADD 310 555 0188 Mom', 'sms', OWNER);
    expect(reply).toContain('Not available in simulation.');
    expectMarked(reply, 'sms');
    expect(b.sms.calls).toHaveLength(0);
    expect(await b.store.read(keys.fam(OWNER))).toBeUndefined();
  });

  it('a tool error is marked too', async () => {
    const b = build();
    for (const channel of ['sms', 'ussd'] as const) {
      const phone = channel === 'sms' ? '+12025550301' : '+12025550302';
      await say(b.app, 'SIMULATE', channel, phone);
      b.store.failWritesWithPrefix = 'bl:zip:';
      const reply = await say(b.app, '77002', channel, phone);
      b.store.failWritesWithPrefix = undefined;
      expect(reply).toContain('That did not work');
      expectMarked(reply, channel);
    }
  });

  it('SIMULATE OFF ends it: the reply says so without the marker, and later replies carry none', async () => {
    const b = build();
    await say(b.app, 'SIMULATE', 'sms', OWNER);
    const off = await say(b.app, 'SIMULATE OFF', 'sms', OWNER);
    expect(off).toBe('Simulation ended. These were not real alerts.');
    expect(await say(b.app, 'MENU', 'sms', OWNER)).not.toContain('SIMULATION');
    expect(await b.store.read(keys.sim(OWNER))).toBeUndefined();
    // EXIT does the same, and `0` at the USSD root reads Exit while Simulation is on.
    await say(b.app, 'SIMULATE', 'sms', OWNER);
    expect(await say(b.app, 'EXIT', 'sms', OWNER)).toBe(off);
    await say(b.app, 'SIMULATE', 'ussd', OWNER);
    expect(await say(b.app, 'MENU', 'ussd', OWNER)).toContain('0 Exit');
    expect(await say(b.app, '0', 'ussd', OWNER)).toBe(off);
    expect(await say(b.app, 'MENU', 'ussd', OWNER)).toContain('0 Back');
  });

  it('Simulation ends by itself after 60 minutes', async () => {
    const b = build();
    await say(b.app, 'SIMULATE', 'sms', OWNER);
    b.clock.advance(blackoutConfig.limits.simulationMs - 1);
    expectMarked(await say(b.app, 'MENU', 'sms', OWNER), 'sms');
    b.clock.advance(1);
    const reply = await say(b.app, 'MENU', 'sms', OWNER);
    expect(reply).not.toContain('SIMULATION');
    expect(await b.store.read(keys.sim(OWNER))).toBeUndefined();
  });

  it('one person in Simulation does not mark another person\'s replies', async () => {
    const b = build();
    await say(b.app, 'SIMULATE', 'sms', OWNER);
    expect(await say(b.app, 'MENU', 'sms', '+12025550999')).not.toContain('SIMULATION');
  });
});
