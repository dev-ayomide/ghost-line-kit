import { MemoryStore, TestClock, maskPhoneNumber } from '@ghostline/kit';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { SendRequest, SendResponse } from '../shared/api.ts';
import { handsetConfig } from '../src/config/handset-config.ts';
import { loadFixtures } from '../src/fixtures/loader.ts';
import { executePlan, preparerFor, toScriptedRequest } from '../src/state/useHandset.ts';
import {
  VISITOR_NUMBER_RE,
  cryptoDigit,
  generateVisitorNumber,
  loadVisitorNumber,
  withVisitor,
  type VisitorStorage,
} from '../src/state/visitor.ts';
import type { HandsetAction } from '../src/state/reducer.ts';
import { ScriptedTransport } from '../src/transport/scripted.ts';
import { createHandler } from '../server/handler.ts';
import { RecordingSms } from '../server/recording-sms.ts';
import { createDeps } from '../server/wire.ts';

const DEMO = handsetConfig.fakeFrom;

/** A digit source that plays back a list of digits, over and over. */
function digits(list: readonly number[]): () => number {
  let i = 0;
  return () => list[i++ % list.length] ?? 0;
}

/** An in-memory stand-in for localStorage. */
class FakeStorage implements VisitorStorage {
  data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('generateVisitorNumber', () => {
  it('is always +2340 and 9 digits, whatever the random source gives', () => {
    fc.assert(
      fc.property(fc.array(fc.double({ noNaN: false }), { minLength: 1, maxLength: 30 }), (source) => {
        const n = generateVisitorNumber(digits(source), DEMO);
        expect(n).toMatch(VISITOR_NUMBER_RE);
        expect(n).not.toBe(DEMO);
      }),
    );
  });

  it('never gives the built-in demo number, which has a seeded sample book', () => {
    // 0,0,0,0,0,5,6,7,8 would make +2340000005678
    expect(generateVisitorNumber(digits([0, 0, 0, 0, 0, 5, 6, 7, 8]), DEMO)).not.toBe(DEMO);
    expect(generateVisitorNumber(digits([0, 0, 0, 0, 0, 5, 6, 7, 9]), DEMO)).toBe('+2340000005679');
  });

  it('the secure digit source returns whole digits from 0 to 9', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i += 1) {
      const d = cryptoDigit();
      expect(Number.isInteger(d)).toBe(true);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(9);
      seen.add(d);
    }
    expect(seen.size).toBe(10);
  });
});

describe('loadVisitorNumber', () => {
  it('makes a number once and keeps it for the same browser', () => {
    const storage = new FakeStorage();
    const first = loadVisitorNumber(storage, digits([1, 2, 3, 4, 5, 6, 7, 8, 9]), DEMO);
    expect(first).toBe('+2340123456789');
    const again = loadVisitorNumber(storage, () => {
      throw new Error('must not draw again');
    }, DEMO);
    expect(again).toBe(first);
  });

  it('gives different browsers different numbers', () => {
    const a = loadVisitorNumber(new FakeStorage(), digits([1, 1, 1, 1, 1, 1, 1, 1, 1]), DEMO);
    const b = loadVisitorNumber(new FakeStorage(), digits([2, 2, 2, 2, 2, 2, 2, 2, 2]), DEMO);
    expect(a).not.toBe(b);
  });

  it('replaces a stored value that is not a valid number, or is the demo number', () => {
    for (const bad of ['', 'hello', '+2348012345678', '+234000000567', DEMO]) {
      const storage = new FakeStorage();
      storage.setItem('phantom-handset:fake-number', bad);
      const n = loadVisitorNumber(storage, digits([4, 4, 4, 4, 4, 4, 4, 4, 4]), DEMO);
      expect(n).toBe('+2340444444444');
      expect(storage.getItem('phantom-handset:fake-number')).toBe(n);
    }
  });

  it('still gives a valid number when storage is missing or throws', () => {
    const throwing: VisitorStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadVisitorNumber(undefined, digits([7]), DEMO)).toMatch(VISITOR_NUMBER_RE);
    expect(loadVisitorNumber(throwing, digits([7]), DEMO)).toMatch(VISITOR_NUMBER_RE);
  });
});

describe('sending: live mode uses the visitor number, scripted mode does not', () => {
  const visitor = '+2340987654321';
  const base: SendRequest = { appId: 'oja-ghost', from: DEMO, text: 'MENU', sessionId: 's1', channel: 'ussd' };
  const response: SendResponse = { messages: [{ text: 'ok' }], trace: [] };

  async function run(prepare: ((r: SendRequest) => SendRequest) | undefined) {
    const wire: SendRequest[] = [];
    const actions: HandsetAction[] = [];
    await executePlan(
      { kind: 'ussd', request: base },
      {
        transport: {
          send: async (r) => {
            wire.push(r);
            return response;
          },
        },
        dispatch: (a) => actions.push(a),
        now: () => 0,
        ...(prepare ? { prepare } : {}),
      },
    );
    return { wire, actions };
  }

  it('live: the wire carries the visitor number, the screen state still sees the built-in one', async () => {
    const { wire, actions } = await run(withVisitor(visitor));
    expect(wire).toHaveLength(1);
    expect(wire[0]).toEqual({ ...base, from: visitor });
    const sent = actions.find((a) => a.type === 'ussd/sent');
    expect(sent && 'request' in sent ? sent.request.from : undefined).toBe(DEMO);
  });

  it('the hook picks the visitor number for live mode and the built-in number for scripted mode', () => {
    expect(preparerFor('live', visitor)(base).from).toBe(visitor);
    expect(preparerFor('scripted', visitor)(base).from).toBe(DEMO);
    expect(preparerFor('scripted', visitor)({ ...base, text: '*385#' }).from).toBe(DEMO);
  });

  it('scripted: the request is unchanged, and the scripted transport answers the same for any number', async () => {
    expect(toScriptedRequest(base).from).toBe(DEMO);
    const { wire } = await run(toScriptedRequest);
    expect(wire[0]?.from).toBe(DEMO);

    const fixtures = loadFixtures().fixtures;
    const transport = new ScriptedTransport(fixtures, { sleep: async () => {}, delayScale: () => 0 });
    for (const appId of ['oja-ghost', 'blackout-line']) {
      const open = appId === 'oja-ghost' ? '*384#' : '*385#';
      const a = await transport.send({ appId, from: DEMO, text: open, sessionId: 's', channel: 'ussd' });
      const b = await transport.send({ appId, from: visitor, text: open, sessionId: 's', channel: 'ussd' });
      expect(b).toEqual(a);
    }
  });

  it('the scripted fixtures still show the built-in masked number, never a visitor number', () => {
    const text = JSON.stringify(loadFixtures().fixtures);
    expect(text).toContain(handsetConfig.fakeFromMasked);
    expect(text).not.toMatch(/\+2340(?!000005678)\d{9}/);
  });
});

describe('two visitors on the live server do not share anything', () => {
  const A = '+2340111222333';
  const B = '+2340444555666';

  function rig() {
    const store = new MemoryStore();
    const clock = new TestClock(Date.UTC(2026, 10, 29, 15, 0, 0));
    const handler = createHandler(createDeps({}, { store, clock, sms: new RecordingSms() }));
    let id = 0;
    const send = async (app: 'oja-ghost' | 'blackout-line', from: string, text: string) => {
      const res = await handler({
        method: 'POST',
        path: `/api/web/${app}`,
        query: {},
        headers: {},
        body: { from, text, channel: 'web', sessionId: `s-${id++}` },
      });
      expect(res.status).toBe(200);
      clock.advance(61_000); // the kit allows 10 messages a minute per number
      const body = res.body as { messages: { text: string }[]; trace: { summary?: string }[] };
      return { text: body.messages.map((m) => m.text).join('\n'), trace: body.trace };
    };
    return { send };
  }

  it('one visitor\'s debt book is not another\'s', async () => {
    const { send } = rig();
    await send('oja-ghost', A, 'Bola owes 4500');
    // Each number starts with its own copy of the sample book (Bola N4,500). A adds N4,500.
    expect((await send('oja-ghost', A, 'book')).text).toContain('Bola N9,000');
    const b = (await send('oja-ghost', B, 'book')).text;
    expect(b).toContain('Bola N4,500');
    expect(b).not.toContain('N9,000');
  });

  it('one visitor\'s Simulation does not mark another\'s replies', async () => {
    const { send } = rig();
    await send('blackout-line', A, 'SIMULATE');
    expect((await send('blackout-line', A, 'MENU')).text.startsWith('SIMULATION ONLY.')).toBe(true);
    expect((await send('blackout-line', B, 'MENU')).text).not.toContain('SIMULATION');
  });

  it('the trace shows a masked number, never the full one', async () => {
    const { send } = rig();
    const { trace } = await send('blackout-line', A, '77002');
    const shown = JSON.stringify(trace);
    expect(shown).not.toContain(A);
    expect(shown).not.toContain(A.slice(1)); // the digits without the plus
    // The same masked style as the built-in number's `+234******5678`.
    expect(maskPhoneNumber(A)).toBe('+234******2333');
    expect(shown).toContain('+234******2333');
  });
});
