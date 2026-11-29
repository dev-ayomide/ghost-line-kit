// P1 (required): an alert summary never drops its action instruction or its source.
import fc from 'fast-check';
import { detectEncoding, formatReply, LIMITS } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { blackoutConfig, summaryCtx } from '../src/app.config.ts';
import { fill } from '../src/copy.ts';
import type { Alert } from '../src/nws.ts';
import {
  actionText,
  minBudget,
  planPage,
  renderAlerts,
  summariseAlert,
  type AlertLike,
  type RenderOpts,
  type SummaryCtx,
} from '../src/summary.ts';
import { toGsm7 } from '../src/text.ts';
import { genAlert, genCtx, genCtxAndBudget, genRealAlert } from './gen.ts';

const tailOf = (ctx: SummaryCtx): string => `${ctx.sourceLine} ${ctx.officialLine}`;
const MIN_ACTION = blackoutConfig.limits.minActionChars;

/** The checks every summary must pass, for any alert and any budget at or above the minimum. */
function checkSummary(alert: AlertLike | null | undefined, ctx: SummaryCtx, budget: number): void {
  const s = summariseAlert(alert, ctx, budget);
  const action = actionText(alert, ctx);
  const room = budget - tailOf(ctx).length - 1;

  expect(s.length).toBeLessThanOrEqual(budget);
  expect(detectEncoding(s)).toBe('GSM-7');
  expect(s).toContain(ctx.sourceLine);
  expect(s).toContain(ctx.officialLine);
  expect(action.length).toBeGreaterThan(0);

  if (action.length <= room) {
    // The whole action fits: it comes first, in full, then the source.
    expect(s.startsWith(`${action} ${ctx.sourceLine}`)).toBe(true);
  } else {
    // Cut: the first characters of the action are kept, the cut ends in "...", the source stays.
    expect(s.endsWith(` ${tailOf(ctx)}`)).toBe(true);
    const cut = s.slice(0, s.length - tailOf(ctx).length - 1);
    expect(cut.endsWith('...')).toBe(true);
    const body = cut.slice(0, -3);
    expect(action.startsWith(body)).toBe(true);
    expect(body.length).toBeGreaterThanOrEqual(MIN_ACTION);
  }
}

describe('P1: summariseAlert keeps the action and the source', () => {
  it('holds for any alert, source and budget', () => {
    fc.assert(
      fc.property(genAlert, genCtxAndBudget, (alert, { ctx, budget }) => {
        checkSummary(alert, ctx, budget);
      }),
    );
  });

  it('the action is the cleaned instruction, or the no-instruction line with a generic safety line', () => {
    fc.assert(
      fc.property(genAlert, genCtx, (alert, ctx) => {
        const action = actionText(alert, ctx);
        const raw = typeof alert === 'object' && alert !== null ? alert.instruction : undefined;
        const cleaned = toGsm7(raw);
        if (cleaned !== '') {
          expect(action).toBe(cleaned);
        } else {
          expect(action.startsWith(ctx.noInstruction)).toBe(true);
          expect(Object.values(ctx.generic).some((g) => action.endsWith(g))).toBe(true);
        }
        expect(detectEncoding(action)).toBe('GSM-7');
      }),
    );
  });

  it('puts the context between the source and the official line, and never before the action', () => {
    const ctx = summaryCtx(blackoutConfig, 'live');
    const s = summariseAlert(
      { event: 'Flash Flood Warning', severity: 'Severe', instruction: 'Move to higher ground now.', area: 'Harris; Fort Bend', untilText: 'Until Fri 9 PM' },
      ctx,
      306,
    );
    expect(s).toBe(
      'Move to higher ground now. Source: US National Weather Service. Flash Flood Warning. Harris; Fort Bend. Until Fri 9 PM. Follow official instructions.',
    );
  });

  // Edge cases, written from reasoning about how a naive summary could lose its source. None of them
  // is a fast-check counterexample: P1 above has not found one. They are fixed examples that keep
  // those situations visible, so they are named "edge case", not "regression".
  it('edge case: a 1500-character instruction is cut, and the source and official line remain', () => {
    const ctx = summaryCtx(blackoutConfig, 'live');
    const s = summariseAlert({ instruction: 'x'.repeat(1500), event: 'Big', severity: 'Extreme' }, ctx, 140);
    expect(s.length).toBeLessThanOrEqual(140);
    expect(s).toContain(ctx.sourceLine);
    expect(s.endsWith(ctx.officialLine)).toBe(true);
    expect(s.startsWith('x'.repeat(MIN_ACTION))).toBe(true);
  });

  it('edge case: a missing instruction still starts with an action line and names the source', () => {
    const ctx = summaryCtx(blackoutConfig, 'live');
    const s = summariseAlert({ instruction: null, severity: 'Extreme' }, ctx, 140);
    expect(s.startsWith('NWS gave no instruction. Take this seriously')).toBe(true);
    expect(s).toContain('Source: US National Weather Service.');
  });

  it('edge case: an instruction made only of emoji and links counts as missing', () => {
    const ctx = summaryCtx(blackoutConfig, 'live');
    const s = summariseAlert({ instruction: '\uD83C\uDF2A\uFE0F https://example.com \u200B' }, ctx, 140);
    expect(s.startsWith(ctx.noInstruction)).toBe(true);
  });

  it('a budget below the minimum is raised to it, never below the action, source or official line', () => {
    const ctx = summaryCtx(blackoutConfig, 'live');
    const s = summariseAlert({ instruction: 'y'.repeat(300) }, ctx, 10);
    expect(s.length).toBeLessThanOrEqual(minBudget(ctx));
    expect(s).toContain(ctx.sourceLine);
    expect(s).toContain(ctx.officialLine);
  });
});

// ---- the page: several summaries in one reply ---------------------------------------------------

const REPLY_BUDGET = LIMITS.reply.maxPreferredSegments * LIMITS.sms.gsm7.concatSegment - 1 - LIMITS.reply.nextStepMaxLength;
const trailer = (hidden: number): string => fill(blackoutConfig.copy.alertsMore, { n: hidden });
const wrapSim = (t: string): string => `${blackoutConfig.copy.simPrefix} ${t} ${blackoutConfig.copy.simSuffix}`;
const SIM_SMS_RESERVE = blackoutConfig.copy.simPrefix.length + blackoutConfig.copy.simSuffix.length + 2;
const SIM_USSD_RESERVE = blackoutConfig.copy.simUssd.length + 1;

function opts(simulating: boolean): RenderOpts {
  return {
    replyBudget: REPLY_BUDGET,
    perAlertMax: blackoutConfig.limits.perAlertSegments * LIMITS.sms.gsm7.concatSegment,
    maxShown: blackoutConfig.limits.pageSize,
    trailer,
    nextStep: blackoutConfig.nextStep,
    reserve: simulating ? SIM_SMS_RESERVE : 0,
    ...(simulating ? { wrap: wrapSim } : {}),
    ussdScreen: LIMITS.ussd.screenSoftTarget,
    ussdHint: simulating ? '' : blackoutConfig.copy.ussdHint,
  };
}

function checkShown(alerts: readonly Alert[], text: string, shown: number, ctx: SummaryCtx): void {
  const lines = text.split('\n');
  for (let i = 0; i < shown; i += 1) {
    const line = lines[i] ?? '';
    const action = actionText(alerts[i], ctx);
    expect(line.startsWith(action) || line.startsWith(action.slice(0, MIN_ACTION))).toBe(true);
    expect(line).toContain(ctx.sourceLine);
    expect(line).toContain(ctx.officialLine);
  }
  const hidden = alerts.length - shown;
  if (hidden > 0) {
    expect(lines).toHaveLength(shown + 1);
    expect(lines[shown]).toBe(trailer(hidden));
  } else {
    expect(lines).toHaveLength(shown);
  }
}

describe('P1: a page of alerts keeps every action and source and is never truncated by the kit', () => {
  it('SMS: whole summaries within three segments, with a line for the alerts not shown', () => {
    fc.assert(
      fc.property(fc.array(genRealAlert, { minLength: 1, maxLength: 6 }), genCtx, (alerts, baseCtx) => {
        const simulating = baseCtx.sourceLine === blackoutConfig.sources.simulation.line;
        const o = opts(simulating);
        const { text, shown } = renderAlerts(alerts, baseCtx, 'sms', o);
        expect(shown).toBeGreaterThanOrEqual(1);
        expect(shown).toBeLessThanOrEqual(Math.min(alerts.length, blackoutConfig.limits.pageSize));
        const final = simulating ? wrapSim(text) : text;
        expect(detectEncoding(final)).toBe('GSM-7');
        const r = formatReply(final, { channel: 'sms', continueConversation: true, nextStep: blackoutConfig.nextStep });
        expect(r.truncated).toBe(false);
        expect(r.segments.length).toBeLessThanOrEqual(LIMITS.reply.maxPreferredSegments);
        checkShown(alerts, text, shown, baseCtx);
      }),
    );
  });

  it('USSD: one summary on a screen of at most 140 characters, with the source and official line', () => {
    fc.assert(
      fc.property(fc.array(genRealAlert, { minLength: 1, maxLength: 4 }), genCtx, (alerts, ctx) => {
        const simulating = ctx.sourceLine === blackoutConfig.sources.simulation.line;
        const { text, shown } = renderAlerts(alerts, ctx, 'ussd', opts(simulating));
        const final = simulating ? `${blackoutConfig.copy.simUssd}\n${text}` : text;
        expect(shown).toBe(1);
        expect(final.length).toBeLessThanOrEqual(LIMITS.ussd.screenSoftTarget);
        expect(detectEncoding(final)).toBe('GSM-7');
        const first = text.split('\n')[0] ?? '';
        const action = actionText(alerts[0], ctx);
        expect(first.startsWith(action) || first.startsWith(action.slice(0, MIN_ACTION))).toBe(true);
        expect(first).toContain(ctx.sourceLine);
        expect(first).toContain(ctx.officialLine);
      }),
    );
  });

  it('USSD keeps the hint when it fits and drops it in Simulation', () => {
    const ctx = summaryCtx(blackoutConfig, 'live');
    const a: Alert = { id: '1', event: 'Storm', severity: 'Severe', instruction: 'Take cover now.' };
    const live = renderAlerts([a], ctx, 'ussd', opts(false));
    expect(live.text.endsWith(blackoutConfig.copy.ussdHint)).toBe(true);
    expect(live.text.length).toBeLessThanOrEqual(LIMITS.ussd.screenSoftTarget);
    const sim = renderAlerts([a], summaryCtx(blackoutConfig, 'simulation'), 'ussd', opts(true));
    expect(sim.text).not.toContain(blackoutConfig.copy.ussdHint);
  });

  it('planPage picks the most summaries whose share is at least the minimum', () => {
    expect(planPage(0, 418, 110, 25)).toEqual({ shown: 0, each: 0 });
    expect(planPage(1, 418, 110, 25)).toEqual({ shown: 1, each: 418 });
    expect(planPage(2, 418, 110, 25)).toEqual({ shown: 2, each: 208 });
    expect(planPage(3, 418, 110, 25)).toEqual({ shown: 3, each: 138 });
    // Five alerts: a trailer is needed, and three still fit.
    expect(planPage(5, 418, 110, 25).shown).toBe(3);
    // A tight budget shows fewer.
    expect(planPage(3, 300, 110, 25).shown).toBe(2);
  });

  // Edge case, found by reading the kit's splitter (it packs words into segments, so long words can
  // push a reply under 418 characters into a fourth segment, which the kit would truncate). It was
  // NOT found by fast-check. The page must then shrink, so the kit never truncates it and drops the source.
  it('edge case: long words make the page shrink instead of letting the kit truncate it', () => {
    const ctx = summaryCtx(blackoutConfig, 'live');
    const long = 'Understandingthethunderstormwarning '.repeat(12);
    const alerts: Alert[] = [1, 2, 3, 4].map((n) => ({ id: String(n), event: 'Storm', severity: 'Severe', instruction: long }));
    const { text, shown } = renderAlerts(alerts, ctx, 'sms', opts(false));
    const r = formatReply(text, { channel: 'sms', continueConversation: true, nextStep: blackoutConfig.nextStep });
    expect(r.truncated).toBe(false);
    expect(r.segments.length).toBeLessThanOrEqual(3);
    expect(shown).toBeGreaterThanOrEqual(1);
    expect(text.split('\n').slice(0, shown).every((l) => l.includes(ctx.sourceLine))).toBe(true);
  });
});
