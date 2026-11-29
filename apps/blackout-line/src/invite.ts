// Invitations: a person asks to add a family number, and that number must agree by replying YES.
// Consent and abuse limits (decision D1): one Invitation per number, 5 members, 5 Invitations a day
// per person, 2 a day per recipient, 7-day expiry and no repeat, NO blocks the number for everyone.
import { hasStopped } from '@ghostline/kit';
import { fill } from './copy.ts';
import { invitationText } from './checkin.ts';
import { addMember, confirmPhone, declinePhone, senderName, type AddFailure } from './family.ts';
import {
  familyCfg,
  loadCounts,
  loadFamily,
  loadRecipient,
  saveFamily,
  type ToolDeps,
} from './context.ts';
import { keys, type BlockRecord, type RevRecord } from './keys.ts';
import { normalisePhone } from './phone.ts';
import { slide } from './window.ts';

const REASON_KEY: Record<AddFailure, 'famBadPhone' | 'famBadLabel' | 'famOwn' | 'famDuplicate' | 'famFull' | 'famRecent'> = {
  invalid_phone: 'famBadPhone',
  invalid_label: 'famBadLabel',
  own_number: 'famOwn',
  duplicate: 'famDuplicate',
  full: 'famFull',
  recently_invited: 'famRecent',
};

async function loadRev(deps: ToolDeps, member: string): Promise<string[]> {
  const rec = await deps.store.read<Partial<RevRecord>>(keys.rev(member));
  return Array.isArray(rec?.owners) ? rec.owners.filter((o): o is string => typeof o === 'string') : [];
}

async function saveRev(deps: ToolDeps, member: string, owners: string[]): Promise<void> {
  if (owners.length === 0) await deps.store.delete(keys.rev(member));
  else await deps.store.write<RevRecord>(keys.rev(member), { v: 1, owners });
}

/**
 * Adds `rawPhone` to the Person's list as `pending` and sends it one Invitation. Returns the reply
 * to the Person. Nothing is queued when a limit applies, and a failed send is rolled back.
 * The refusal for a blocked or stopped number does not say why.
 */
export async function inviteMember(
  deps: ToolDeps,
  owner: string,
  rawPhone: string,
  rawLabel: string,
): Promise<string> {
  const { config } = deps;
  const copy = config.copy;
  const official = { official: config.officialLine };
  if (deps.sms === undefined) return fill(copy.famUnavailable, official);
  const now = deps.clock.now();

  const list = await loadFamily(deps, owner);
  const added = addMember(list, { phone: rawPhone, label: rawLabel, owner, now }, familyCfg(config));
  if (!added.ok) return fill(copy[REASON_KEY[added.reason]], { max: config.limits.familyMax });
  const member = added.member;

  if ((await deps.store.read<BlockRecord>(keys.block(member.phone))) !== undefined) return copy.famCannot;
  if (await hasStopped(deps.store, member.phone)) return copy.famCannot;

  const counts = await loadCounts(deps, owner);
  const mine = slide(counts.inv, now, config.limits.dayMs, config.limits.invitesPerDay);
  const recipient = await loadRecipient(deps, member.phone);
  const theirs = slide(recipient.inv, now, config.limits.dayMs, config.limits.invitesPerRecipientPerDay);
  if (!mine.allowed || !theirs.allowed) return copy.famTooMany;
  if (!(await deps.rateLimiter.check(member.phone, 'outbound'))) return copy.famTooMany;

  const owners = await loadRev(deps, member.phone);
  const nextOwners = owners.includes(owner) ? owners : [...owners, owner];
  if (nextOwners.length > config.limits.reverseIndexMax) return copy.famTooMany;

  // Write the list, then the reverse index, then send. A failure puts both back.
  await saveFamily(deps, owner, added.list);
  await saveRev(deps, member.phone, nextOwners);
  let sent = false;
  try {
    const text = invitationText(senderName(list, owner), copy, config.shortCode);
    sent = (await deps.sms.send({ to: member.phone, text })).ok;
  } catch {
    sent = false;
  }
  if (!sent) {
    await saveFamily(deps, owner, list);
    await saveRev(deps, member.phone, owners);
    return copy.famInviteFailed;
  }

  await deps.store.write(keys.cnt(owner), { ...counts, inv: mine.times });
  await deps.store.write(keys.rcpt(member.phone), { v: 1, inv: theirs.times });
  deps.logger.info({ event: 'INVITATION_SENT', phoneNumber: member.phone });
  return fill(copy.famAdded, { label: member.label });
}

/**
 * A number answers an Invitation. YES confirms it for every Person who has a live Invitation out
 * to it, and tells each of them. NO blocks the number for everyone and declines it everywhere.
 */
export async function answerInvitation(
  deps: ToolDeps,
  sender: string,
  answer: 'yes' | 'no',
): Promise<string> {
  const { config } = deps;
  const copy = config.copy;
  const now = deps.clock.now();
  const member = normalisePhone(sender) ?? sender;
  const owners = await loadRev(deps, member);

  if (answer === 'no') {
    await deps.store.write<BlockRecord>(keys.block(member), { v: 1, at: now });
    for (const owner of owners) {
      const list = await loadFamily(deps, owner);
      const result = declinePhone(list, member);
      if (result.changed) await saveFamily(deps, owner, result.list);
    }
    return copy.noDone;
  }

  let confirmed = 0;
  for (const owner of owners) {
    const list = await loadFamily(deps, owner);
    const result = confirmPhone(list, member, now, familyCfg(config));
    if (!result.changed) continue;
    await saveFamily(deps, owner, result.list);
    confirmed += 1;
    const label = list.members.find((m) => normalisePhone(m.phone) === member)?.label ?? '';
    if (deps.sms !== undefined) {
      try {
        await deps.sms.send({ to: owner, text: fill(copy.ownerConfirm, { label }) });
      } catch {
        // A failed notice to the owner does not undo the member's YES.
      }
    }
  }
  return confirmed === 0 ? copy.yesNone : fill(copy.yesDone, { n: confirmed });
}
