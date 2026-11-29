// Family list operations. Pure: no function mutates its input, and a failure returns no list.
// The types (Member, FamilyList) live in keys.ts.
import type { FamilyList, Member } from './keys.ts';
import { lastFour, normalisePhone, validLabel } from './phone.ts';

export interface FamilyCfg {
  /** Most members on a list (5). */
  familyMax: number;
  /** An Invitation expires after this long (7 days). */
  inviteTtlMs: number;
  /** The same Person cannot invite the same number again for this long (7 days). */
  inviteRepeatMs: number;
}

export type AddFailure =
  | 'invalid_phone'
  | 'invalid_label'
  | 'own_number'
  | 'duplicate'
  | 'full'
  | 'recently_invited';

export type AddResult =
  | { ok: true; list: FamilyList; member: Member }
  | { ok: false; reason: AddFailure };

export function emptyFamily(): FamilyList {
  return { v: 1, members: [], invited: {} };
}

/**
 * Adds a `pending` member. Checks, in order: a valid number, a valid label, not the owner's
 * own number, not already on the list (whatever its status), room (5, counting pending,
 * confirmed and declined), and no Invitation to the same number in the last 7 days.
 */
export function addMember(
  list: FamilyList,
  input: { phone: string; label: string; owner: string; now: number },
  cfg: FamilyCfg,
): AddResult {
  const phone = normalisePhone(input.phone);
  if (phone === undefined) return { ok: false, reason: 'invalid_phone' };
  const label = input.label.trim();
  if (!validLabel(label)) return { ok: false, reason: 'invalid_label' };
  if (normalisePhone(input.owner) === phone) return { ok: false, reason: 'own_number' };
  if (list.members.some((m) => normalisePhone(m.phone) === phone)) {
    return { ok: false, reason: 'duplicate' };
  }
  if (list.members.length >= cfg.familyMax) return { ok: false, reason: 'full' };
  const last = list.invited[phone];
  if (last !== undefined && input.now - last < cfg.inviteRepeatMs) {
    return { ok: false, reason: 'recently_invited' };
  }
  const member: Member = { phone, label, status: 'pending', invitedAt: input.now };
  return {
    ok: true,
    member,
    list: { ...list, members: [...list.members, member], invited: { ...list.invited, [phone]: input.now } },
  };
}

/**
 * Removes the n-th member (1-based, as `FAMILY LIST` numbers them). The member is deleted, with
 * no tombstone. `invited` keeps the time of the last Invitation, so the 7-day no-repeat holds.
 */
export function removeNth(
  list: FamilyList,
  n: number,
): { ok: true; list: FamilyList; removed: Member } | { ok: false } {
  if (!Number.isInteger(n) || n < 1 || n > list.members.length) return { ok: false };
  const removed = list.members[n - 1];
  if (removed === undefined) return { ok: false };
  return { ok: true, removed, list: { ...list, members: list.members.filter((_, i) => i !== n - 1) } };
}

/** A `pending` member whose Invitation is still live becomes `confirmed`. Nothing else changes. */
export function confirmPhone(
  list: FamilyList,
  phone: string,
  now: number,
  cfg: FamilyCfg,
): { list: FamilyList; changed: boolean } {
  const target = normalisePhone(phone);
  let changed = false;
  const members = list.members.map((m) => {
    if (m.status === 'pending' && normalisePhone(m.phone) === target && now < m.invitedAt + cfg.inviteTtlMs) {
      changed = true;
      return { ...m, status: 'confirmed' as const };
    }
    return m;
  });
  return { list: changed ? { ...list, members } : list, changed };
}

/**
 * The number said NO: a `pending` or `confirmed` member becomes `declined`, so no Check_In
 * reaches it. A member that is already declined stays so.
 */
export function declinePhone(list: FamilyList, phone: string): { list: FamilyList; changed: boolean } {
  const target = normalisePhone(phone);
  let changed = false;
  const members = list.members.map((m) => {
    if ((m.status === 'pending' || m.status === 'confirmed') && normalisePhone(m.phone) === target) {
      changed = true;
      return { ...m, status: 'declined' as const };
    }
    return m;
  });
  return { list: changed ? { ...list, members } : list, changed };
}

/** Pending members whose Invitation ran out become `declined`. Old `invited` entries are pruned. */
export function expire(list: FamilyList, now: number, cfg: FamilyCfg): FamilyList {
  const members = list.members.map((m) =>
    m.status === 'pending' && now >= m.invitedAt + cfg.inviteTtlMs ? { ...m, status: 'declined' as const } : m,
  );
  const invited = Object.fromEntries(
    Object.entries(list.invited).filter(([, at]) => now - at < cfg.inviteRepeatMs),
  );
  return { ...list, members, invited };
}

/** Removes every member with this number, and the Invitation record for it. Used by DELETE. */
export function forgetPhone(list: FamilyList, phone: string): FamilyList {
  const target = normalisePhone(phone) ?? phone;
  const invited = { ...list.invited };
  delete invited[target];
  return { ...list, members: list.members.filter((m) => normalisePhone(m.phone) !== target), invited };
}

/** How a Person is named in messages to family. */
export function senderName(list: FamilyList | undefined, ownerPhone: string): string {
  return list?.selfLabel ?? `Contact ending ${lastFour(ownerPhone)}`;
}
