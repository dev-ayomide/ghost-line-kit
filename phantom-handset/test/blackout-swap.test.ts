import { MemoryStore, StoreError, TestClock, type Clock } from '@ghostline/kit';
import { createBlackoutLine } from '@ghostline/blackout-line';
import { createOjaGhost } from '@ghostline/oja-ghost';
import { describe, expect, it } from 'vitest';
import type { HandsetApp } from '../server/apps.ts';
import { createHandler } from '../server/handler.ts';
import { RECORDING_LIMIT, RecordingSms } from '../server/recording-sms.ts';
import { createDeps } from '../server/wire.ts';

// Compile-time check: the real apps must be assignable to HandsetApp (typecheck covers this file).
const _blackout: HandsetApp = createBlackoutLine();
const _oja: HandsetApp = createOjaGhost();
void _blackout;
void _oja;

const OWNER = '+2340111111111';
const MEMBER = '+2340222222222';
const START = Date.UTC(2026, 10, 29, 15, 0, 0);

interface Rig {
  store: MemoryStore;
  clock: TestClock;
  sms: RecordingSms;
  /** The text of every message of the reply, joined, and the first message alone. */
  send: (text: string, channel: 'web' | 'ussd', from?: string) => Promise<{ all: string; first: string }>;
  clockCalls: () => number;
}

function setup(store: MemoryStore = new MemoryStore()): Rig {
  const clock = new TestClock(START);
  let calls = 0;
  const counting: Clock = {
    now: () => {
      calls += 1;
      return clock.now();
    },
  };
  const sms = new RecordingSms();
  const handler = createHandler(createDeps({ HANDSET_TRACE: 'off' }, { store, clock: counting, sms }));
  const send: Rig['send'] = async (text, channel, from = OWNER) => {
    const res = await handler({
      method: 'POST',
      path: '/api/web/blackout-line',
      query: {},
      headers: {},
      body: { from, text, channel, sessionId: `s-${from}` },
    });
    expect(res.status).toBe(200);
    const messages = (res.body as { messages: { text: string }[] }).messages;
    // The kit allows 10 messages a minute per number, and each reply segment counts. A person
    // does not type faster than that, so each message here is a minute after the last.
    clock.advance(61_000);
    return { all: messages.map((m) => m.text).join('\n'), first: messages[0]?.text ?? '' };
  };
  return { store, clock, sms, send, clockCalls: () => calls };
}

describe('blackout-line in the handset', () => {
  it('walks the menu, a ZIP, the shelter, and Simulation with nothing sent to family', async () => {
    const { send, sms } = setup();

    // USSD: dialling *385# sends MENU. The root screen fits a 140-character screen.
    const menu = await send('MENU', 'ussd');
    expect(menu.first.length).toBeLessThanOrEqual(140);
    expect(menu.first).toContain('1 Alerts');
    expect(menu.first).toContain('0 Back');
    expect(menu.first).toContain('Call 911');

    // SMS: a demo ZIP. The reply leads with the action, names its (demo) source, and says to follow officials.
    const alerts = await send('77002', 'web');
    expect(alerts.first.startsWith('Move to higher ground now.')).toBe(true);
    expect(alerts.all).toContain('Source: DEMO data, not live NWS.');
    expect(alerts.all).toContain('Follow official instructions.');

    const shelter = await send('SHELTER', 'web');
    expect(shelter.all).toContain('DEMO shelter list, not real.');
    expect(shelter.all).toContain('Follow official instructions.');
    expect(shelter.all).not.toMatch(/open now/i);

    // Simulation: every reply is marked, and OK sends nothing to anyone.
    const on = await send('SIMULATE', 'web');
    expect(on.first.startsWith('SIMULATION ONLY.')).toBe(true);
    for (const text of ['77002', 'OK', 'HELP', 'MENU']) {
      const reply = await send(text, 'web');
      expect(reply.first.startsWith('SIMULATION ONLY.'), text).toBe(true);
    }
    expect(sms.sent).toHaveLength(0);
    const ussd = await send('MENU', 'ussd');
    expect(ussd.first.startsWith('SIMULATION ONLY\n')).toBe(true);
    expect(ussd.first.length).toBeLessThanOrEqual(140);
  });

  it('a first-time visitor who texts a ZIP still gets the action first, then the emergency line', async () => {
    const { send } = setup();
    const reply = await send('77002', 'web', '+2340333333333');
    expect(reply.first.startsWith('Move to higher ground now.')).toBe(true);
    expect(reply.all).toContain('Call 911 in an emergency.');
  });

  it('shares one store and clock between the handler and the app', async () => {
    const { send, store, clockCalls } = setup();
    expect(await store.read(`bl:zip:${OWNER}`)).toBeUndefined();
    const before = clockCalls();
    await send('77002', 'web');
    // The app wrote through the store that the handler's processor also uses.
    expect(await store.read(`bl:zip:${OWNER}`)).toBeDefined();
    expect(await store.read(`user:${OWNER}`)).toEqual({ subscribed: true });
    expect(clockCalls()).toBeGreaterThan(before);
  });

  it('family consent and a check-in work end to end, and every message stays in the recording adapter', async () => {
    const { send, sms } = setup();
    const add = await send(`FAMILY ADD ${MEMBER} Mom`, 'web');
    expect(add.all).toContain('Invitation sent to Mom.');
    expect(sms.sent).toHaveLength(1);
    expect(sms.sent[0]?.to).toBe(MEMBER);
    expect(sms.sent[0]?.text).toContain('Reply YES to agree.');

    // Before YES nothing reaches Mom.
    expect((await send('OK', 'web')).all).toContain('Nobody was sent your message.');
    expect(sms.sent).toHaveLength(1);

    // Mom answers YES through the real pipeline, which also records her as subscribed.
    expect((await send('YES', 'web', MEMBER)).all).toContain('Done. You will get check-ins from 1 contact(s).');
    expect(sms.sent.map((m) => m.to)).toEqual([MEMBER, OWNER]); // the owner is told Mom said YES

    const ok = await send('OK', 'web');
    expect(ok.all).toContain('Sent to 1 of 1 people.');
    const toMom = sms.sent.filter((m) => m.to === MEMBER && m.text.includes("says: I'm OK"));
    expect(toMom).toHaveLength(1);

    // STOP from Mom is honoured: the next check-in reaches nobody.
    await send('STOP', 'web', MEMBER);
    const before = sms.sent.length;
    const later = await send('HELP', 'web');
    expect(later.all.startsWith('If you are in danger call 911.')).toBe(true);
    expect(sms.sent).toHaveLength(before);
  });

  it('DELETE erases a person and their family record through the kit', async () => {
    const { send, store } = setup();
    await send(`FAMILY ADD ${MEMBER} Mom`, 'web');
    expect(await store.read(`bl:fam:${OWNER}`)).toBeDefined();
    await send('DELETE', 'web');
    expect(await store.read(`bl:fam:${OWNER}`)).toBeUndefined();
    expect(await store.read(`bl:rev:${MEMBER}`)).toBeUndefined();
    expect(await store.read(`user:${OWNER}`)).toBeUndefined();
  });

  it('uses the app errorCopy for a kit failure: the text says MENU, never HELP', async () => {
    class FailingStore extends MemoryStore {
      fail = false;
      override async read<T>(key: string): Promise<T | undefined> {
        if (this.fail) throw new StoreError('read', key);
        return super.read<T>(key);
      }
    }
    const store = new FailingStore();
    const { send } = setup(store);
    await send('MENU', 'web');
    store.fail = true;
    const down = await send('MENU', 'web');
    expect(down.all).toBe('Service briefly unavailable. Try again in a moment. Listen to local radio for alerts.');
  });
});

describe('RecordingSms', () => {
  it('records what it is asked to send and returns success', async () => {
    const sms = new RecordingSms();
    const result = await sms.send({ to: MEMBER, text: 'hello' });
    expect(result.ok).toBe(true);
    expect(sms.sent).toEqual([{ to: MEMBER, text: 'hello' }]);
  });

  it('keeps only the most recent messages', async () => {
    const sms = new RecordingSms();
    for (let i = 0; i < RECORDING_LIMIT + 5; i += 1) await sms.send({ to: MEMBER, text: `m${i}` });
    expect(sms.sent).toHaveLength(RECORDING_LIMIT);
    expect(sms.sent[0]?.text).toBe('m5');
  });

  it('has no webhook and no delivery reports, and `sent` is a copy', async () => {
    const sms = new RecordingSms();
    expect(sms.parseWebhook().ok).toBe(false);
    expect(sms.receiveDeliveryReport().ok).toBe(false);
    expect(typeof sms.onDeliveryStatus(() => {})).toBe('function');
    await sms.send({ to: MEMBER, text: 'x' });
    (sms.sent as { to: string; text: string }[]).pop();
    expect(sms.sent).toHaveLength(1);
  });
});
