import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { handsetConfig } from '../src/config/handset-config';
import { LABEL_MAX, plainLabel } from '../src/trace/traceLabel';
import { getApps } from '../server/apps.ts';
import { MemoryStore, SystemClock } from '@ghostline/kit';

const NUM_RUNS = Number(process.env.FC_NUM_RUNS ?? 100);
const copy = handsetConfig.copy.trace.plain;

const genEvent = fc.record({
  type: fc.constantFrom('reasoning', 'tool_call', 'tool_result'),
  title: fc.oneof(
    fc.string({ maxLength: 120 }),
    fc.stringMatching(/^[A-Za-z_ ]{0,40}$/).map((s) => `Understood as "${s}"`),
    fc.stringMatching(/^[A-Za-z]{0,20}$/).map((s) => `Keyword ${s} handled`),
    fc.constantFrom('__proto__', 'constructor', 'toString'),
  ),
  tool: fc.option(
    fc.oneof(fc.string({ maxLength: 40 }), fc.constantFrom('__proto__', 'constructor', 'hasOwnProperty', ...Object.keys(copy.tools))),
    { nil: undefined },
  ),
  ok: fc.option(fc.boolean(), { nil: undefined }),
});

describe('plainLabel (property)', () => {
  it('is never empty, never longer than the limit, and never shows a long digit run', () => {
    fc.assert(
      fc.property(genEvent, (ev) => {
        const label = plainLabel(ev, copy);
        expect(label.trim()).not.toBe('');
        expect(label.length).toBeLessThanOrEqual(LABEL_MAX);
        expect(label).not.toMatch(/\d{8,}/);
        expect(label).not.toMatch(/\d{3,}[\d* -]*\d{3,}/);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('does not copy free text from a title with digits into the label', () => {
    const label = plainLabel({ type: 'reasoning', title: 'Understood as "price 2348012345678"', tool: undefined, ok: undefined }, copy);
    expect(label).toBe(copy.reasoningFallback);
  });

  it('every tool of both apps has its own label, not the fallback', () => {
    const apps = getApps({ store: new MemoryStore(), clock: new SystemClock(), sms: { channel: 'sms' } as never });
    expect(apps.length).toBeGreaterThanOrEqual(2);
    for (const app of apps) {
      for (const tool of app.tools) {
        const label = plainLabel({ type: 'tool_call', title: `Calling ${tool.name}`, tool: tool.name, ok: undefined }, copy);
        expect(label, `${app.id}/${tool.name}`).not.toBe(copy.toolFallback);
      }
    }
  });

  it('turns the kit titles into plain words', () => {
    const l = (title: string) => plainLabel({ type: 'reasoning', title, tool: undefined, ok: undefined }, copy);
    expect(l('Understood as "report_price"')).toBe('Understood your message as "report price"');
    expect(l('Keyword STOP handled')).toBe('Handling the STOP command');
    expect(l('Not understood, asking the user to try HELP')).toBe('Did not understand, so suggesting HELP');
  });
});
