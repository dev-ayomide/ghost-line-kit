import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MemoryStore, TestClock } from '@ghostline/kit';
import { ojaConfig } from '../src/app.config.ts';
import { eraseUserData } from '../src/erase.ts';
import { bookKey, bookSeedKey } from '../src/keys.ts';
import { applyLedger, emptyLedger, type Ledger } from '../src/ledger.ts';
import { makeEnsureSeeded } from '../src/seed.ts';
import { coreTools } from '../src/tools.ts';

const T0 = Date.UTC(2026, 10, 19, 10, 0, 0);
const NUM_RUNS = Number(process.env.FC_NUM_RUNS ?? 100);

const genPhone = fc.stringMatching(/^\d{10}$/).map((d) => `+2340${d}`);
const genTwo = fc.tuple(genPhone, genPhone).filter(([a, b]) => a !== b);

/** The Sample_Book exactly as ojaConfig.demo.book describes it. */
function sampleBook(): Ledger {
  let ledger = emptyLedger(true);
  for (const d of ojaConfig.demo.book) {
    for (const e of d.entries) {
      const res = applyLedger(ledger, { kind: e.type, name: d.name, amount: e.amount, at: T0 }, ojaConfig.limits);
      if (!res.ok) throw new Error('bad demo book');
      ledger = res.ledger;
    }
  }
  return ledger;
}

function world() {
  const store = new MemoryStore();
  const clock = new TestClock(T0);
  const tools = coreTools({ store, clock, demo: true, ensureSeeded: makeEnsureSeeded(store, clock, true) });
  const call = async (name: string, phone: string, text: string): Promise<string> =>
    String(await tools.find((t) => t.name === name)!.execute({ phoneNumber: phone, channel: 'sms', text }));
  return { store, call };
}

describe('sample book per number (property)', () => {
  it('gives each of two numbers its own book, and a change to one leaves the other alone', async () => {
    await fc.assert(
      fc.asyncProperty(genTwo, async ([a, b]) => {
        const { store, call } = world();
        await call('book', a, 'book');
        await call('book', b, 'book');
        const expected = sampleBook();
        expect(await store.read<Ledger>(bookKey(a))).toEqual(expected);
        expect(await store.read<Ledger>(bookKey(b))).toEqual(expected);
        // A changes its book, then erases it. B's book never changes.
        await call('ledger', a, 'Bola owes 1000');
        expect(await store.read<Ledger>(bookKey(a))).not.toEqual(expected);
        expect(await store.read<Ledger>(bookKey(b))).toEqual(expected);
        await eraseUserData(store, a);
        expect(await store.read<Ledger>(bookKey(b))).toEqual(expected);
        expect(await store.read(bookSeedKey(b))).toBeDefined();
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('seeding the same number twice, with other numbers between, gives the same book as once', async () => {
    await fc.assert(
      fc.asyncProperty(genPhone, fc.array(genPhone, { maxLength: 4 }), async (me, others) => {
        const { store, call } = world();
        await call('book', me, 'book');
        for (const o of others) await call('book', o, 'book');
        await call('book', me, 'book');
        expect(await store.read<Ledger>(bookKey(me))).toEqual(sampleBook());
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
