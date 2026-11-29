// The tools. `defineTool` wraps every handler so that a tool never throws, the first reply ends
// with the emergency line, and the Simulation marker is added in exactly one place.
import { internalErrorCode, LIMITS, type ChannelType, type Tool } from '@ghostline/kit';
import { z } from 'zod';
import { alertsHandler, nextHandler, shelterHandler } from './alert-handlers.ts';
import { routeIntent, parseFamily } from './commands.ts';
import { fill } from './copy.ts';
import { removeNth } from './family.ts';
import {
  loadFamily,
  saveFamily,
  type Handler,
  type HandlerCtx,
  type Reply,
  type ToolDeps,
} from './context.ts';
import { clearFlow, expectsText, loadFlow, rootReply, startCheckIn, stepHandler } from './flows.ts';
import { answerInvitation, inviteMember } from './invite.ts';
import { keys, type CheckInRecord, type RevRecord, type SeenRecord, type SimRecord } from './keys.ts';
import { withMarker } from './marker.ts';
import { normalisePhone, lastFour, validLabel } from './phone.ts';
import { previewCheckIn, runCheckIn } from './send.ts';

/** Every tool takes the same input. `text` is cut to 320 characters and the schema never fails on it. */
export const Input = z.object({
  phoneNumber: z.string().min(1).max(20),
  channel: z.enum(['sms', 'ussd', 'web']),
  text: z.string().transform((s) => s.slice(0, 320)),
});

/** Whether Simulation is on for this Person. A record past its time is deleted and counts as off. */
async function loadSim(deps: ToolDeps, phone: string, now: number): Promise<boolean> {
  const rec = await deps.store.read<SimRecord>(keys.sim(phone));
  if (rec === undefined) return false;
  if (rec.v === 1 && typeof rec.until === 'number' && rec.until > now) return true;
  await deps.store.delete(keys.sim(phone));
  return false;
}

/** True the first time a number is seen. */
async function markSeen(deps: ToolDeps, phone: string): Promise<boolean> {
  if ((await deps.store.read<SeenRecord>(keys.seen(phone))) !== undefined) return false;
  await deps.store.write<SeenRecord>(keys.seen(phone), { v: 1 });
  return true;
}

function errorText(deps: ToolDeps, channel: ChannelType): string {
  const { copy, officialLine } = deps.config;
  return fill(channel === 'ussd' ? copy.errorReplyUssd : copy.errorReply, { official: officialLine });
}

/**
 * Wraps a handler. In order: read Simulation, note a first-time number, run the handler, add the
 * first-use line after the reply (SMS and web) and the Simulation marker. Any error is logged by code only and
 * becomes a short reply that still carries the marker, so a tool never throws into the kit.
 */
export function defineTool(
  deps: ToolDeps,
  name: string,
  description: string,
  handler: Handler,
  opts: { noPrefix?: boolean } = {},
): Tool {
  const { copy, emergencyNumber } = deps.config;
  return {
    name,
    description,
    inputSchema: Input,
    execute: async (raw: unknown): Promise<string> => {
      let channel: ChannelType = 'sms';
      let sim = false;
      try {
        const input = Input.parse(raw);
        channel = input.channel;
        const now = deps.clock.now();
        sim = await loadSim(deps, input.phoneNumber, now);
        const first = await markSeen(deps, input.phoneNumber);
        // After the reply, never before it: an alert must lead with the action (emergency copy rule).
        const suffix =
          first && channel !== 'ussd' && opts.noPrefix !== true
            ? `\n${fill(copy.firstUse, { emergency: emergencyNumber })}`
            : '';
        const out: Reply = await handler({
          phone: input.phoneNumber,
          channel,
          text: input.text,
          sim,
          now,
          suffix,
        });
        const text = typeof out === 'string' ? out : out.text;
        const marker = typeof out === 'string' ? sim : out.marker;
        return withMarker(`${text}${suffix}`, marker, channel, copy);
      } catch (err) {
        try {
          deps.logger.error({ error: internalErrorCode(err) });
        } catch {
          // Logging must never break a reply.
        }
        return withMarker(errorText(deps, channel), sim, channel, copy);
      }
    },
  };
}

/** A tool reached by a command word. It ends any active menu flow first. */
function commandTool(
  deps: ToolDeps,
  name: string,
  description: string,
  handler: Handler,
  opts: { noPrefix?: boolean } = {},
): Tool {
  return defineTool(
    deps,
    name,
    description,
    async (ctx) => {
      await clearFlow(deps.store, ctx.phone);
      return handler(ctx);
    },
    opts,
  );
}

// ---------- handlers ----------

const menuHandler =
  (deps: ToolDeps): Handler =>
  async (ctx) =>
    rootReply(deps, ctx);

/** FAMILY LIST, ADD, REMOVE and NAME. */
function familyHandler(deps: ToolDeps): Handler {
  const { config } = deps;
  const copy = config.copy;
  return async (ctx) => {
    const cmd = parseFamily(ctx.text);
    if (cmd.kind === 'unknown') return copy.famUsage;

    if (cmd.kind === 'add') {
      if (ctx.sim) return copy.simNoFamily;
      return inviteMember(deps, ctx.phone, cmd.phone, cmd.label);
    }

    const list = await loadFamily(deps, ctx.phone);

    if (cmd.kind === 'name') {
      const label = cmd.label.trim();
      if (!validLabel(label)) return copy.famNameBad;
      await saveFamily(deps, ctx.phone, { ...list, selfLabel: label });
      return fill(copy.famName, { label });
    }

    if (cmd.kind === 'remove') {
      const result = removeNth(list, cmd.n);
      if (!result.ok) return copy.famRemoveBad;
      await saveFamily(deps, ctx.phone, result.list);
      const member = normalisePhone(result.removed.phone) ?? result.removed.phone;
      const rev = await deps.store.read<Partial<RevRecord>>(keys.rev(member));
      const owners = (Array.isArray(rev?.owners) ? rev.owners : []).filter((o) => o !== ctx.phone);
      if (owners.length === 0) await deps.store.delete(keys.rev(member));
      else await deps.store.write<RevRecord>(keys.rev(member), { v: 1, owners });
      // No later check-in reaches a removed member, not even a repeat of one still open.
      const open = await deps.store.read<CheckInRecord>(keys.ci(ctx.phone));
      if (open !== undefined && Array.isArray(open.recipients)) {
        await deps.store.write(keys.ci(ctx.phone), {
          ...open,
          recipients: open.recipients.filter((r) => r.phone !== member),
        });
      }
      return fill(copy.famRemoved, { label: result.removed.label });
    }

    // list
    if (list.members.length === 0) return copy.famEmpty;
    const lines = list.members.map(
      (m, i) => `${i + 1} ${m.label} ${config.statusWords[m.status]} ..${lastFour(m.phone)}`,
    );
    if (ctx.channel !== 'ussd') return fill(copy.famList, { items: lines.join('\n') });
    // USSD: as many whole lines as fit a screen (with room for the Simulation marker).
    const max = LIMITS.ussd.screenSoftTarget - (copy.simUssd.length + 1);
    for (let k = lines.length; k >= 0; k -= 1) {
      const body = fill(copy.famList, { items: lines.slice(0, k).join('\n') });
      const text = k === lines.length ? body : `${body}\n${copy.famListMoreUssd}`;
      if (text.length <= max) return text;
    }
    return copy.famListMoreUssd;
  };
}

function checkinHandler(deps: ToolDeps, step: Handler): Handler {
  return async (ctx) => {
    const kind = routeIntent(ctx.text) === 'checkin_help' ? 'help' : 'ok';
    const flow = await loadFlow(deps.store, ctx.phone, ctx.now);
    // A person typing the word OK as an answer (a name, say) must not alarm their family. HELP always sends.
    if (kind === 'ok' && flow !== undefined && expectsText(flow)) return step(ctx);
    await clearFlow(deps.store, ctx.phone);
    const ussd = ctx.channel === 'ussd';
    // On USSD one stray digit is easy to press: ask first (Requirement 7.11).
    if (ussd) return startCheckIn(deps, ctx, kind);
    return ctx.sim ? previewCheckIn(deps, ctx.phone, kind, false) : runCheckIn(deps, ctx.phone, kind, false);
  };
}

function simulateHandler(deps: ToolDeps): Handler {
  const { config } = deps;
  return async (ctx) => {
    const t = ctx.text.trim().toUpperCase();
    if (/\bOFF\b/.test(t) || t === 'EXIT') {
      await deps.store.delete(keys.sim(ctx.phone));
      return { text: config.copy.simOff, marker: false };
    }
    await deps.store.write<SimRecord>(keys.sim(ctx.phone), { v: 1, until: ctx.now + config.limits.simulationMs });
    return {
      text: fill(config.copy.simOn, { minutes: Math.round(config.limits.simulationMs / 60_000) }),
      marker: true,
    };
  };
}

function consentHandler(deps: ToolDeps): Handler {
  return async (ctx) => answerInvitation(deps, ctx.phone, routeIntent(ctx.text) === 'no' ? 'no' : 'yes');
}

/** Every tool of the app. */
export function buildTools(deps: ToolDeps): Tool[] {
  const shelter = shelterHandler(deps);
  const family = familyHandler(deps);
  const step = stepHandler(deps, { shelter, family });
  const alerts = alertsHandler(deps);

  return [
    commandTool(deps, 'menu', 'Show the menu and the emergency line.', menuHandler(deps), { noPrefix: true }),
    // A ZIP typed after the SHELTER prompt answers that prompt, not a new alerts request.
    defineTool(deps, 'alerts', 'Active official alerts for a US ZIP.', async (ctx) => {
      const flow = await loadFlow(deps.store, ctx.phone, ctx.now);
      await clearFlow(deps.store, ctx.phone);
      return flow?.flow === 'shelter' ? shelter(ctx) : alerts(ctx);
    }),
    commandTool(deps, 'alerts_next', 'The next page of alerts for the saved ZIP.', nextHandler(deps)),
    commandTool(deps, 'shelter', 'The nearest listed shelter (demo list).', shelter),
    defineTool(deps, 'checkin', 'Tell the family list you are OK, or that you need help.', checkinHandler(deps, step)),
    commandTool(deps, 'family', 'Manage the family list.', family),
    commandTool(deps, 'simulate', 'Turn the storm simulation on or off.', simulateHandler(deps)),
    commandTool(deps, 'consent', 'Answer a family invitation with YES or NO.', consentHandler(deps)),
    defineTool(deps, 'step', 'A menu step, typed input for a flow, or a message not understood.', step),
  ];
}

