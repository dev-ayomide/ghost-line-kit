// Check-in planning and the texts sent to family. Pure.
import type { Messages } from './copy.ts';
import { fill } from './copy.ts';
import type { Member } from './keys.ts';
import { normalisePhone } from './phone.ts';

/**
 * Who a Check_In goes to: the confirmed members whose number is valid, who are not the owner,
 * who are subscribed (the kit knows them and they have not sent STOP), each number exactly once,
 * in list order. Numbers are compared in E.164, so the same number written two ways counts once.
 * Pending, declined, removed, unsubscribed, duplicate and own numbers never appear.
 */
export function planCheckIn(
  owner: string,
  members: readonly Member[],
  subscribed: ReadonlySet<string>,
): string[] {
  const ownerPhone = normalisePhone(owner) ?? owner;
  const known = new Set<string>();
  for (const s of subscribed) known.add(normalisePhone(s) ?? s);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    if (m.status !== 'confirmed') continue;
    const phone = normalisePhone(m.phone);
    if (phone === undefined || phone === ownerPhone || !known.has(phone) || seen.has(phone)) continue;
    seen.add(phone);
    out.push(phone);
  }
  return out;
}

/** The SMS a family member gets. `HELP` starts with the action. Never includes a location or alert text. */
export function checkInText(
  kind: 'ok' | 'help',
  sender: string,
  copy: Messages,
  emergency: string,
): string {
  return fill(kind === 'ok' ? copy.checkInOk : copy.checkInHelp, { sender, emergency });
}

/** The one SMS that asks a new number for consent. No alert text, no location, no link. */
export function invitationText(asker: string, copy: Messages, code: string): string {
  return fill(copy.invitation, { asker, code });
}
