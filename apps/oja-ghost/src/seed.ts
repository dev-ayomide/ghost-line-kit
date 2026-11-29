// Demo data: sample price reports for every commodity and market (shared, seeded once), and a
// sample debt book that each phone number gets on its first use.
// Deterministic (no randomness) and idempotent. All values are illustrative, not from a survey.
// Whether to seed at all (the demo flag) is decided by the caller; see makeEnsureSeeded.
import type { Clock, Store } from '@ghostline/kit';
import { ojaConfig } from './app.config.ts';
import {
  bookKey,
  bookSeedKey,
  pxKey,
  pxLastKey,
  SEED_KEY,
  type PxLastRecord,
  type SeedRecord,
} from './keys.ts';
import { applyLedger, emptyLedger, type Ledger } from './ledger.ts';
import { refPrice, type PriceDay, type Rep } from './prices.ts';
import { lagosDay } from './when.ts';

/** Sample reports sit this far around the reference price. */
const SAMPLE_FACTORS = [0.97, 1.0, 1.03] as const;

const round100 = (n: number): number => Math.round(n / 100) * 100;

/** Seeds the shared sample prices once. The marker is written last, so a failure is retried. */
export async function seedPrices(store: Store, clock: Clock): Promise<void> {
  if ((await store.read<SeedRecord>(SEED_KEY)) !== undefined) return;
  const now = clock.now();
  const day = lagosDay(now);
  for (const market of ojaConfig.markets) {
    for (const commodity of ojaConfig.commodities) {
      const key = pxKey(market.id, commodity.id, day);
      // Never overwrite a day record that already exists.
      if ((await store.read<PriceDay>(key)) !== undefined) continue;
      const ref = refPrice(market.id, commodity.id) ?? commodity.basePrice;
      const accepted: Rep[] = SAMPLE_FACTORS.map((f, i) => ({
        id: i + 1,
        amount: round100(ref * f),
        at: now,
        demo: true as const,
      }));
      const record: PriceDay = { v: 1, next: accepted.length + 1, accepted, rejected: [] };
      await store.write(key, record);
      const ptr: PxLastRecord = { v: 1, day };
      await store.write(pxLastKey(market.id, commodity.id), ptr);
    }
  }

  // Written last, so a failure in the middle is retried on the next call.
  const marker: SeedRecord = { v: 1, day };
  await store.write(SEED_KEY, marker);
}

/**
 * Gives one phone number its own copy of the sample debt book, flagged as demo data. It runs on
 * the first use of that number. It never overwrites a ledger that exists, and it writes the
 * marker last. DELETE removes the book and the marker (erase.ts), so the next use starts fresh.
 */
export async function seedBook(store: Store, clock: Clock, phone: string): Promise<void> {
  if ((await store.read<SeedRecord>(bookSeedKey(phone))) !== undefined) return;
  if ((await store.read<Ledger>(bookKey(phone))) === undefined) {
    const now = clock.now();
    let ledger = emptyLedger(true);
    for (const debtor of ojaConfig.demo.book) {
      for (const e of debtor.entries) {
        const res = applyLedger(ledger, { kind: e.type, name: debtor.name, amount: e.amount, at: now }, ojaConfig.limits);
        if (!res.ok) throw new Error(`Demo ledger invalid: ${res.reason}`);
        ledger = res.ledger;
      }
    }
    await store.write(bookKey(phone), ledger);
  }
  const marker: SeedRecord = { v: 1, day: lagosDay(clock.now()) };
  await store.write(bookSeedKey(phone), marker);
}
/**
 * Returns a function that seeds the demo data for one phone number: shared prices once, and the
 * number's own sample book on its first use. Calls that overlap share one run. A failure is
 * retried on the next call. When `demo` is false it does nothing.
 */
export function makeEnsureSeeded(store: Store, clock: Clock, demo: boolean): (phone: string) => Promise<void> {
  if (!demo) return async () => {};
  let prices: Promise<void> | undefined;
  const books = new Map<string, Promise<void>>();
  return async (phone: string) => {
    if (!prices) {
      prices = seedPrices(store, clock).catch((err: unknown) => {
        prices = undefined;
        throw err;
      });
    }
    await prices;
    // Not cached after it settles: the marker in the store decides, so a book that DELETE erased
    // is seeded again on the next use.
    let run = books.get(phone);
    if (!run) {
      run = seedBook(store, clock, phone).finally(() => books.delete(phone));
      books.set(phone, run);
    }
    await run;
  };
}
