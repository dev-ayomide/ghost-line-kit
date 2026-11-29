// Alert summaries for SMS and USSD. Pure.
// Rule that matters most: a summary never drops its action instruction or its source.
// Layout: action, source line, context (event, area, end time), official line.
import { formatReply, LIMITS, type ChannelType } from '@ghostline/kit';
import { toSeverity, type Alert, type Severity } from './nws.ts';
import { cutAtWord, toGsm7 } from './text.ts';

export interface SummaryCtx {
  /** `Source: US National Weather Service.`, or the demo or simulation line. */
  sourceLine: string;
  /** `Follow official instructions.` */
  officialLine: string;
  /** `NWS gave no instruction.` (the demo and simulation sources have their own wording). */
  noInstruction: string;
  /** One generic safety line per severity, used when the alert has no instruction. */
  generic: Record<Severity, string>;
  /** The first characters of the action that are always kept (40). */
  minActionChars: number;
}

/** Every field is optional and untyped: summaries must survive any input. */
export interface AlertLike {
  event?: unknown;
  severity?: unknown;
  instruction?: unknown;
  area?: unknown;
  untilText?: unknown;
}

function asObject(alert: AlertLike | null | undefined): AlertLike {
  return typeof alert === 'object' && alert !== null ? alert : {};
}

/** What the person should do: the cleaned instruction, or the no-instruction line plus a generic safety line. */
export function actionText(alert: AlertLike | null | undefined, ctx: SummaryCtx): string {
  const a = asObject(alert);
  const cleaned = toGsm7(a.instruction);
  if (cleaned !== '') return cleaned;
  return `${ctx.noInstruction} ${ctx.generic[toSeverity(a.severity)]}`;
}

/**
 * Cuts `action` to fit `room` characters and ends it with `...`. The cut is at a word
 * boundary, but never leaves fewer than `minChars` characters of the action.
 */
export function cutAction(action: string, room: number, minChars: number): string {
  if (action.length <= room) return action;
  const maxBody = Math.max(room - 3, 0);
  let body = cutAtWord(action, maxBody);
  if (body.length < minChars) body = action.slice(0, maxBody);
  return `${body}...`;
}

/** The smallest budget that holds `minActionChars` of action, `...`, the source line and the official line. */
export function minBudget(ctx: SummaryCtx): number {
  return ctx.minActionChars + 3 + 1 + `${ctx.sourceLine} ${ctx.officialLine}`.length;
}

function withDot(s: string): string {
  return s === '' || s.endsWith('.') ? s : `${s}.`;
}

/** Context in priority order: event, area, end time. Each piece is whole or absent. */
function contextPieces(a: AlertLike): string[] {
  const event = withDot(toGsm7(a.event));
  const areas = toGsm7(a.area)
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s !== '')
    .slice(0, 2)
    .join('; ');
  const area = withDot(cutAtWord(areas, 40));
  const until = withDot(toGsm7(a.untilText));
  return [event, area, until].filter((p) => p !== '');
}

/**
 * One alert as text of at most `budget` characters. Never throws. The action comes first
 * and the source line and official line are always present. When space is short, context
 * is dropped from the end first, and only then is the action cut (keeping its first
 * `minActionChars` characters). A `budget` below `minBudget` is raised to it.
 */
export function summariseAlert(
  alert: AlertLike | null | undefined,
  ctx: SummaryCtx,
  budget: number,
): string {
  const a = asObject(alert);
  const tail = `${ctx.sourceLine} ${ctx.officialLine}`;
  const floor = minBudget(ctx);
  const usable = Number.isFinite(budget) ? Math.max(budget, floor) : floor;
  const room = usable - tail.length - 1;
  const action = actionText(a, ctx);
  if (action.length > room) {
    return `${cutAction(action, room, ctx.minActionChars)} ${tail}`;
  }
  let out = `${action} ${ctx.sourceLine}`;
  let left = room - action.length;
  for (const piece of contextPieces(a)) {
    if (piece.length + 1 > left) break;
    out += ` ${piece}`;
    left -= piece.length + 1;
  }
  return `${out} ${ctx.officialLine}`;
}

/**
 * How many whole summaries a page holds and how much each may use. Picks the largest
 * `shown` (up to `maxShown`) whose share is at least `min`. `trailerLen` is the length of
 * the "more alerts" line, counted only when some alerts stay hidden.
 */
export function planPage(
  count: number,
  replyBudget: number,
  min: number,
  trailerLen: number,
  maxShown = 3,
): { shown: number; each: number } {
  if (count <= 0) return { shown: 0, each: 0 };
  for (let shown = Math.min(count, maxShown); shown >= 1; shown -= 1) {
    const trailer = count > shown ? trailerLen + 1 : 0;
    const each = Math.floor((replyBudget - trailer - (shown - 1)) / shown);
    if (each >= min) return { shown, each };
  }
  return { shown: 1, each: min };
}

export interface RenderOpts {
  /** Whole-reply budget on SMS and web, before the next step (418). */
  replyBudget: number;
  /** Most one summary may use (two segments, 306). */
  perAlertMax: number;
  /** Most summaries on one page (3). */
  maxShown: number;
  /** The line that says how many alerts are not shown. */
  trailer: (hidden: number) => string;
  /** The next-step text the kit adds to the reply. */
  nextStep: string;
  /** Characters the caller adds around the reply (the Simulation marker). 0 when none. */
  reserve: number;
  /** What the caller adds around the reply. Used to check the final text fits. */
  wrap?: (text: string) => string;
  /** USSD screen size (140). */
  ussdScreen: number;
  /** USSD: tells the person where the full text is. Dropped when it does not fit. */
  ussdHint?: string;
}

const SHRINK_STEP = 4;

/**
 * A page of whole alert summaries. On USSD, only the top alert. On SMS and web, up to
 * `maxShown` summaries and a line that says how many are hidden. The page is checked with
 * the kit's own `formatReply`, and shrunk until the kit would send it in full, so the kit
 * never truncates it and the source never lands in a later message.
 */
export function renderAlerts(
  alerts: readonly Alert[],
  ctx: SummaryCtx,
  channel: ChannelType,
  opts: RenderOpts,
): { text: string; shown: number } {
  const count = alerts.length;
  if (count === 0) return { text: '', shown: 0 };
  const min = minBudget(ctx);

  if (channel === 'ussd') {
    const base = opts.ussdScreen - opts.reserve;
    const hint = opts.ussdHint ?? '';
    const withHint = base - hint.length - 1;
    const useHint = hint !== '' && withHint >= min;
    const body = summariseAlert(alerts[0], ctx, useHint ? withHint : base);
    return { text: useHint ? `${body}\n${hint}` : body, shown: 1 };
  }

  const wrap = opts.wrap ?? ((t: string): string => t);
  const replyBudget = opts.replyBudget - opts.reserve;
  const trailerLen = opts.trailer(count).length;
  const eachFor = (shown: number): number => {
    const trailer = count > shown ? trailerLen + 1 : 0;
    return Math.floor((replyBudget - trailer - (shown - 1)) / shown);
  };
  const build = (shown: number, each: number): string => {
    const lines = alerts.slice(0, shown).map((a) => summariseAlert(a, ctx, each));
    if (count > shown) lines.push(opts.trailer(count - shown));
    return lines.join('\n');
  };
  const fits = (text: string): boolean => {
    const r = formatReply(wrap(text), {
      channel: 'sms',
      continueConversation: true,
      nextStep: opts.nextStep,
    });
    return !r.truncated && r.segments.length <= LIMITS.reply.maxPreferredSegments;
  };

  const plan = planPage(count, replyBudget, min, trailerLen, opts.maxShown);
  for (let shown = plan.shown; shown >= 1; shown -= 1) {
    const start = Math.min(eachFor(shown), opts.perAlertMax);
    for (let each = start; each >= min; each -= SHRINK_STEP) {
      const text = build(shown, each);
      if (fits(text)) return { text, shown };
    }
    const text = build(shown, min);
    if (fits(text)) return { text, shown };
  }
  // One minimal summary is under 160 characters with its next step, so this is not reached in practice.
  return { text: build(1, min), shown: 1 };
}
