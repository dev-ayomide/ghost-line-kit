// Check-ins: OK or HELP to the people on a family list who have said YES.
// Each eligible member gets the message exactly once (while the process runs), however many times
// the same check-in repeats: a record is written before any send, a member marked `sent` is never
// sent to again, and a repeat of the same kind within 30 seconds reuses the record.
// Limit: if the process stops after a send succeeds and before `sent` is written, that one member
// may get a second message on a repeat. The Store has no atomic update, so this is accepted.
import { isSubscribed } from '@ghostline/kit';
import { fill } from './copy.ts';
import { checkInText, planCheckIn } from './checkin.ts';
import { senderName } from './family.ts';
import { loadCounts, loadFamily, type ToolDeps } from './context.ts';
import { keys, type CheckInRecord, type FamilyList } from './keys.ts';
import { normalisePhone } from './phone.ts';
import { slide } from './window.ts';

export type CheckInKind = 'ok' | 'help';

interface Plan {
  list: FamilyList;
  /** E.164 numbers to send to, in list order, once each. */
  recipients: string[];
  /** Distinct confirmed members with a valid number. */
  confirmed: number;
  pending: number;
}

async function plan(deps: ToolDeps, owner: string): Promise<Plan> {
  const list = await loadFamily(deps, owner);
  const confirmed = new Set<string>();
  const subscribed = new Set<string>();
  for (const m of list.members) {
    const phone = normalisePhone(m.phone);
    if (m.status !== 'confirmed' || phone === undefined) continue;
    confirmed.add(phone);
    if (await isSubscribed(deps.store, phone)) subscribed.add(phone);
  }
  const pending = new Set(
    list.members.filter((m) => m.status === 'pending').map((m) => normalisePhone(m.phone) ?? m.phone),
  );
  return { list, recipients: planCheckIn(owner, list.members, subscribed), confirmed: confirmed.size, pending: pending.size };
}

function danger(deps: ToolDeps, kind: CheckInKind): string[] {
  return kind === 'help' ? [fill(deps.config.copy.helpDanger, { emergency: deps.config.emergencyNumber })] : [];
}

function isRecord(v: unknown): v is CheckInRecord {
  if (v === null || typeof v !== 'object') return false;
  const r = v as Partial<CheckInRecord>;
  return r.v === 1 && (r.kind === 'ok' || r.kind === 'help') && typeof r.at === 'number' && Array.isArray(r.recipients);
}

/**
 * Sends the check-in and returns the reply to the Person: how many were sent and how many were
 * not, then the official line. `HELP` replies start with the emergency line.
 */
export async function runCheckIn(
  deps: ToolDeps,
  owner: string,
  kind: CheckInKind,
  ussd: boolean,
): Promise<string> {
  const { config } = deps;
  const copy = config.copy;
  const official = { official: config.officialLine };
  const now = deps.clock.now();
  if (deps.sms === undefined) return [...danger(deps, kind), fill(copy.ciUnavailable, official)].join(' ');

  const p = await plan(deps, owner);
  if (p.recipients.length === 0) {
    return [...danger(deps, kind), fill(ussd ? copy.ciNoneUssd : copy.ciNone, official)].join(' ');
  }

  const stored = await deps.store.read<unknown>(keys.ci(owner));
  let rec: CheckInRecord;
  if (isRecord(stored) && stored.kind === kind && now - stored.at < config.limits.dedupeMs) {
    // The same check-in again (a double press or a retry): finish the record, send nothing twice.
    rec = stored;
    for (const phone of p.recipients) {
      if (!rec.recipients.some((r) => r.phone === phone)) rec.recipients.push({ phone, status: 'queued', attempts: 0 });
    }
  } else {
    const counts = await loadCounts(deps, owner);
    const times = kind === 'ok' ? counts.ok : counts.help;
    const max = kind === 'ok' ? config.limits.okPerHour : config.limits.helpPerHour;
    const window = slide(times, now, config.limits.hourMs, max);
    if (!window.allowed) {
      return [...danger(deps, kind), fill(copy.ciLimit, { kind: kind === 'ok' ? 'OK' : 'HELP', ...official })].join(' ');
    }
    await deps.store.write(keys.cnt(owner), kind === 'ok' ? { ...counts, ok: window.times } : { ...counts, help: window.times });
    rec = {
      v: 1,
      id: `ci-${now}`,
      kind,
      at: now,
      recipients: p.recipients.map((phone) => ({ phone, status: 'queued' as const, attempts: 0 })),
    };
  }
  // The record is written before any send, so a crash leaves `queued` entries, not nothing.
  await deps.store.write(keys.ci(owner), rec);

  const text = checkInText(kind, senderName(p.list, owner), copy, config.emergencyNumber);
  for (const phone of p.recipients) {
    const entry = rec.recipients.find((r) => r.phone === phone);
    if (entry === undefined || entry.status === 'sent') continue;
    delete entry.reason;
    if (!(await deps.rateLimiter.check(phone, 'outbound'))) {
      entry.status = 'failed';
      entry.reason = 'limited';
      await deps.store.write(keys.ci(owner), rec);
      continue;
    }
    entry.status = 'failed';
    for (let attempt = 0; attempt < config.limits.sendTries; attempt += 1) {
      entry.attempts += 1;
      let ok = false;
      try {
        ok = (await deps.sms.send({ to: phone, text })).ok;
      } catch {
        ok = false;
      }
      if (ok) {
        entry.status = 'sent';
        break;
      }
    }
    await deps.store.write(keys.ci(owner), rec);
  }

  const sent = p.recipients.filter((phone) => rec.recipients.some((r) => r.phone === phone && r.status === 'sent')).length;
  const notSent = Math.max(0, p.confirmed - sent);
  deps.logger.info({ event: `CHECKIN_${kind.toUpperCase()} ${sent} of ${p.confirmed}`, phoneNumber: owner });
  const parts = [...danger(deps, kind), fill(copy.ciSent, { sent, total: p.confirmed })];
  if (notSent > 0) parts.push(fill(copy.ciFailed, { n: notSent }));
  if (p.pending > 0) parts.push(fill(copy.ciPending, { n: p.pending }));
  parts.push(config.officialLine);
  return parts.join(' ');
}

/** Simulation: says who would have been sent the message. Sends nothing and writes nothing. */
export async function previewCheckIn(
  deps: ToolDeps,
  owner: string,
  kind: CheckInKind,
  ussd: boolean,
): Promise<string> {
  const { config } = deps;
  const copy = config.copy;
  const p = await plan(deps, owner);
  const head = danger(deps, kind);
  if (p.recipients.length === 0) return [...head, copy.ciPreviewNone, config.officialLine].join(' ');
  const body = ussd
    ? fill(copy.ciPreviewUssd, { n: p.recipients.length })
    : fill(copy.ciPreview, {
        names: p.recipients
          .map((phone) => p.list.members.find((m) => normalisePhone(m.phone) === phone)?.label ?? '')
          .join(', '),
      });
  return [...head, body, config.officialLine].join(' ');
}

/** How many people a check-in would reach now. Used by the USSD confirm screen. */
export async function eligibleCount(deps: ToolDeps, owner: string): Promise<number> {
  return (await plan(deps, owner)).recipients.length;
}
