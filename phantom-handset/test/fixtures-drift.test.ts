/**
 * The scripted Blackout Line demo must show what the real app says.
 * This test records the demo from the real app and compares it with the committed fixture.
 * If the app's wording, a menu or a trace step changes, the fixture is stale and this fails.
 *
 * To update the fixture on purpose:  pnpm fixtures:record   (then review the diff)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { detectEncoding } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { parseFixture } from '../src/fixtures/schema.ts';
import {
  BLACKOUT_FIXTURE_PATH,
  FIXTURE_TITLE,
  SCRIPT,
  recordBlackoutFixture,
  serialiseFixture,
} from './support/record-blackout.ts';

const FILE = fileURLToPath(new URL(`../${BLACKOUT_FIXTURE_PATH}`, import.meta.url));

describe('scripted Blackout Line fixture', () => {
  if (process.env['RECORD_FIXTURES'] === '1') {
    it('re-records the fixture from the real app', async () => {
      writeFileSync(FILE, serialiseFixture(await recordBlackoutFixture()));
    });
    return;
  }

  it('equals what the real app says (re-record with `pnpm fixtures:record`)', async () => {
    const committed: unknown = JSON.parse(readFileSync(FILE, 'utf8'));
    expect(committed).toEqual(JSON.parse(serialiseFixture(await recordBlackoutFixture())));
  });

  it('the recording is deterministic: recording twice gives the same fixture', async () => {
    expect(serialiseFixture(await recordBlackoutFixture())).toBe(serialiseFixture(await recordBlackoutFixture()));
  });

  it('is a valid fixture with one step per scripted message', async () => {
    const parsed = parseFixture(JSON.parse(readFileSync(FILE, 'utf8')), 'blackout-line-demo.json');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.fixture.steps.map((s) => `${s.when.kind}:${s.when.input}`)).toEqual(
      SCRIPT.map((s) => `${s.kind}:${s.input}`),
    );
  });

  describe('is labelled DEMO and keeps the emergency rules', () => {
    const fixture = JSON.parse(readFileSync(FILE, 'utf8')) as Awaited<ReturnType<typeof recordBlackoutFixture>>;
    // One entry per step: the segments of a long SMS reply joined back into the text the person reads.
    const replies = fixture.steps.map((s) => ({
      kind: s.when.kind,
      input: s.when.input,
      text: s.replies.map((r) => r.text).join(''),
    }));
    const allText = replies.map((r) => r.text).join('\n');

    it('the title says DEMO', () => {
      expect(fixture.title).toBe(FIXTURE_TITLE);
      expect(fixture.title).toContain('DEMO');
    });

    it('every reply that names a source says DEMO or SIMULATION, never a live source', () => {
      for (const r of replies.filter((x) => x.text.includes('Source:'))) {
        expect(r.text, `${r.kind} ${r.input}`).toMatch(/Source: (DEMO data|SIMULATION)/);
      }
      expect(allText).not.toContain('Source: US National Weather Service');
      expect(allText).toContain('Source: DEMO data, not live NWS.');
    });

    it('never claims a shelter is open, and labels the shelter list as demo', () => {
      expect(allText).not.toMatch(/open now/i);
      expect(allText).toContain('DEMO shelter list, not real.');
    });

    it('never tells anyone to send HELP for options (HELP means I need help)', () => {
      expect(allText).not.toMatch(/HELP for options/i);
    });

    it('every alert and shelter reply tells people to follow official instructions', () => {
      for (const r of replies.filter((x) => /Source:|DEMO shelter list/.test(x.text))) {
        expect(r.text, `${r.kind} ${r.input}`).toContain('Follow official instructions.');
      }
    });

    it('every simulation reply is marked SIMULATION ONLY', () => {
      const simStart = fixture.steps.findIndex((s) => s.when.input === 'simulate');
      const simEnd = fixture.steps.findIndex((s) => s.when.input === 'simulate off');
      expect(simStart).toBeGreaterThan(-1);
      for (const step of fixture.steps.slice(simStart, simEnd)) {
        const text = step.replies.map((r) => r.text).join('');
        expect(text.startsWith('SIMULATION ONLY.'), step.when.input).toBe(true);
        expect(text, step.when.input).toContain('Not real. Send SIMULATE OFF to end.');
      }
      expect(fixture.steps[simEnd]?.replies[0]?.text.startsWith('Simulation ended. These were not real alerts.')).toBe(true);
    });

    it('every reply is GSM-7, and every USSD screen fits 140 characters', () => {
      for (const r of replies) {
        expect(detectEncoding(r.text), `${r.kind} ${r.input}`).toBe('GSM-7');
        if (r.kind === 'ussd') expect(r.text.length, r.input).toBeLessThanOrEqual(140);
      }
    });

    it('shows only the built-in masked number in the trace, never a full number', () => {
      const trace = JSON.stringify(fixture.steps.map((s) => s.trace));
      expect(trace).toContain('+234******5678');
      expect(trace).not.toContain('+2340000005678');
    });
  });
});
