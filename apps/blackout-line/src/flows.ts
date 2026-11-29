// USSD and SMS menu steps. The flow record lives at bl:flow:<phone>; only picks are stored, never a
// half-built check-in or invitation, so a timeout can never send anything (Requirement 10.4).
// Terminal results reuse the shared handlers, passed in.
import { LIMITS, type Store } from '@ghostline/kit';
import { fill } from './copy.ts';
import { eligibleCount, previewCheckIn, runCheckIn, type CheckInKind } from './send.ts';
import type { Handler, HandlerCtx, Reply, ToolDeps } from './context.ts';
import { keys, type FlowName, type FlowRecord } from './keys.ts';
import { confirmScreen, familyScreen, promptScreen, rootScreen } from './screens.ts';
import { loadZipRecord } from './zip-record.ts';

const FLOWS: readonly FlowName[] = ['alerts', 'shelter', 'ok', 'help', 'family'];

function isFlowRecord(v: unknown): v is FlowRecord {
  if (v === null || typeof v !== 'object') return false;
  const r = v as Partial<FlowRecord>;
  return (
    r.v === 1 &&
    typeof r.flow === 'string' &&
    (FLOWS as readonly string[]).includes(r.flow) &&
    Array.isArray(r.path) &&
    r.path.every((p) => typeof p === 'string') &&
    r.data !== null &&
    typeof r.data === 'object' &&
    typeof r.exp === 'number'
  );
}

/** The active flow, or undefined when there is none or it has expired. */
export async function loadFlow(store: Store, phone: string, now: number): Promise<FlowRecord | undefined> {
  const rec = await store.read<unknown>(keys.flow(phone));
  if (!isFlowRecord(rec)) return undefined;
  if (rec.exp <= now) {
    await store.delete(keys.flow(phone));
    return undefined;
  }
  return rec;
}

async function saveFlow(deps: ToolDeps, phone: string, flow: FlowName, path: string[]): Promise<void> {
  const rec: FlowRecord = {
    v: 1,
    flow,
    path,
    data: {},
    exp: deps.clock.now() + LIMITS.ussd.sessionTimeoutMs,
  };
  await deps.store.write(keys.flow(phone), rec);
}

export async function clearFlow(store: Store, phone: string): Promise<void> {
  await store.delete(keys.flow(phone));
}

/** True while a flow waits for typed text (a ZIP, a number and name, a list number, a name). */
export function expectsText(flow: FlowRecord): boolean {
  if (flow.flow === 'alerts' || flow.flow === 'shelter') return true;
  return flow.flow === 'family' && flow.path.length > 0;
}

/** The root menu: a numbered screen on USSD, the command list on SMS and web. */
export function rootReply(deps: ToolDeps, ctx: HandlerCtx): string {
  const { config } = deps;
  if (ctx.channel === 'ussd') return rootScreen(config, ctx.sim);
  return fill(config.copy.menuSms, { emergency: config.emergencyNumber, official: config.officialLine });
}

/** Starts the confirm step of a check-in (USSD: one press must not send a message to family). */
export async function startCheckIn(deps: ToolDeps, ctx: HandlerCtx, kind: CheckInKind): Promise<Reply> {
  const n = await eligibleCount(deps, ctx.phone);
  if (n === 0) return runResult(deps, ctx, kind);
  await saveFlow(deps, ctx.phone, kind, []);
  return confirmScreen(deps.config, kind, n);
}

function runResult(deps: ToolDeps, ctx: HandlerCtx, kind: CheckInKind): Promise<string> {
  const ussd = ctx.channel === 'ussd';
  return ctx.sim ? previewCheckIn(deps, ctx.phone, kind, ussd) : runCheckIn(deps, ctx.phone, kind, ussd);
}

const FAMILY_COMMANDS: Record<string, string> = { '2': 'FAMILY ADD', '3': 'FAMILY REMOVE', '4': 'FAMILY NAME' };

function familyPrompt(deps: ToolDeps, pick: string): string {
  const copy = deps.config.copy;
  return pick === '2' ? copy.promptAdd : pick === '3' ? copy.promptRemove : copy.promptName;
}

/** The screen for a flow's current state. */
async function screenFor(deps: ToolDeps, ctx: HandlerCtx, flow: FlowRecord): Promise<string> {
  const { config } = deps;
  if (flow.flow === 'ok' || flow.flow === 'help') {
    return confirmScreen(config, flow.flow, await eligibleCount(deps, ctx.phone));
  }
  if (flow.flow === 'family') {
    const pick = flow.path[0];
    return pick === undefined ? familyScreen(config) : promptScreen(config, familyPrompt(deps, pick));
  }
  return promptScreen(config, config.copy.promptZip);
}

export interface StepHandlers {
  shelter: Handler;
  family: Handler;
}

/** Handles menu digits, back (`0`), menu (`00`), and typed input for the active flow. */
export function stepHandler(deps: ToolDeps, h: StepHandlers): Handler {
  const { config } = deps;
  const copy = config.copy;

  return async (ctx) => {
    const text = ctx.text.trim();
    const ussd = ctx.channel === 'ussd';
    const flow = await loadFlow(deps.store, ctx.phone, ctx.now);

    if (text === '00') {
      await clearFlow(deps.store, ctx.phone);
      return rootReply(deps, ctx);
    }
    if (text === '0') {
      if (flow !== undefined && flow.path.length > 0) {
        const back: FlowRecord = { ...flow, path: flow.path.slice(0, -1) };
        await saveFlow(deps, ctx.phone, back.flow, back.path);
        return screenFor(deps, ctx, back);
      }
      if (flow !== undefined) {
        await clearFlow(deps.store, ctx.phone);
        return rootReply(deps, ctx);
      }
      if (ctx.sim) {
        // At the root, `0` reads Exit while Simulation is on (decision D5).
        await deps.store.delete(keys.sim(ctx.phone));
        return { text: copy.simOff, marker: false };
      }
      return rootReply(deps, ctx);
    }

    if (flow !== undefined) return inFlow(flow, text, ctx);

    if (/^[1-5]$/.test(text)) return startFlow(Number(text), ctx);
    return fill(ussd ? copy.unrecognizedUssd : copy.unrecognized, {});
  };

  async function startFlow(pick: number, ctx: HandlerCtx): Promise<Reply> {
    switch (pick) {
      case 1:
        await saveFlow(deps, ctx.phone, 'alerts', []);
        return promptScreen(config, copy.promptZip);
      case 2: {
        if ((await loadZipRecord(deps, ctx.phone)) !== undefined) return h.shelter({ ...ctx, text: '' });
        await saveFlow(deps, ctx.phone, 'shelter', []);
        return promptScreen(config, copy.promptZip);
      }
      case 3:
        return startCheckIn(deps, ctx, 'ok');
      case 4:
        return startCheckIn(deps, ctx, 'help');
      default:
        await saveFlow(deps, ctx.phone, 'family', []);
        return familyScreen(config);
    }
  }

  async function inFlow(flow: FlowRecord, text: string, ctx: HandlerCtx): Promise<Reply> {
    if (flow.flow === 'ok' || flow.flow === 'help') {
      if (text === '1') {
        await clearFlow(deps.store, ctx.phone);
        return runResult(deps, ctx, flow.flow);
      }
      if (text === '2') {
        await clearFlow(deps.store, ctx.phone);
        return copy.ciCancelled;
      }
      return screenFor(deps, ctx, flow);
    }

    if (flow.flow === 'family') {
      const pick = flow.path[0];
      if (pick === undefined) {
        if (text === '1') {
          await clearFlow(deps.store, ctx.phone);
          return h.family({ ...ctx, text: 'FAMILY LIST' });
        }
        if (text === '2' || text === '3' || text === '4') {
          await saveFlow(deps, ctx.phone, 'family', [text]);
          return promptScreen(config, familyPrompt(deps, text));
        }
        return familyScreen(config);
      }
      await clearFlow(deps.store, ctx.phone);
      return h.family({ ...ctx, text: `${FAMILY_COMMANDS[pick] ?? 'FAMILY'} ${text}` });
    }

    // alerts or shelter: a ZIP would have reached the alerts tool, so this is not a ZIP.
    return `${copy.zipBad}\n${promptScreen(config, copy.promptZip)}`;
  }
}
