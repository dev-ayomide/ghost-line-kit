import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LIMITS } from '@ghostline/kit';
import { chipsFor, validateChip, type Chip } from '../src/chips/chips';
import { handsetConfig } from '../src/config/handset-config';

const NUM_RUNS = Number(process.env.FC_NUM_RUNS ?? 100);
const limits = { sms: LIMITS.sms };
const dialLabel = handsetConfig.copy.chips;

describe('quick-start chips (config)', () => {
  it('every chip of every app is valid for the real server limits (property over the config)', () => {
    const all = handsetConfig.apps.flatMap((app) => chipsFor(app, dialLabel).map((chip) => ({ app, chip })));
    expect(all.length).toBeGreaterThan(0);
    fc.assert(
      fc.property(fc.constantFrom(...all), ({ chip }) => {
        expect(validateChip(chip, limits)).toEqual([]);
      }),
      { numRuns: Math.max(NUM_RUNS, all.length * 2) },
    );
  });

  it('a dial chip dials the app\'s own USSD code and is labelled with it', () => {
    for (const app of handsetConfig.apps) {
      const dial = chipsFor(app, dialLabel).filter((c) => c.kind === 'dial');
      expect(dial).toHaveLength(1);
      expect(dial[0]?.value).toBe(app.ussdCode);
      expect(dial[0]?.label).toContain(app.ussdCode);
    }
  });

  it('has the chips from the handoff, in order', () => {
    const texts = (id: string) =>
      chipsFor(handsetConfig.apps.find((a) => a.id === id)!, dialLabel).map((c) => c.label);
    expect(texts('oja-ghost')).toEqual(['price rice mile12', 'how much does bola owe', 'Bola owes me 5000', 'Dial *384#']);
    expect(texts('blackout-line')).toEqual(['77002', 'SHELTER', 'SIMULATE', 'Dial *385#']);
  });

  it('flags any generated text with a non-GSM-7 character or more than one segment', () => {
    const bad = fc.oneof(
      fc.string({ minLength: 1, maxLength: 20 }).map((s) => `${s}\u20A6`), // naira sign
      fc.string({ minLength: 1, maxLength: 20 }).map((s) => `${s}|`), // not counted as GSM-7 by the kit
      fc.constant('a').chain(() => fc.integer({ min: LIMITS.sms.gsm7.singleSegment + 1, max: 400 })).map((n) => 'a'.repeat(n)),
    );
    fc.assert(
      fc.property(bad, (value) => {
        const chip: Chip = { id: 'x', kind: 'text', label: value, value };
        expect(validateChip(chip, limits).length).toBeGreaterThan(0);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
