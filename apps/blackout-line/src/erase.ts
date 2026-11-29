// The DELETE sweep. The kit deletes its own keys, then calls this to erase the app's.
// A number can be a Person (owns a list) and a member (is on other people's lists). Both are erased.
// Every step tolerates a missing record, so a second call changes nothing.
import type { Store } from '@ghostline/kit';
import { forgetPhone } from './family.ts';
import { keys, type CheckInRecord, type FamilyList, type RevRecord } from './keys.ts';
import { normalisePhone } from './phone.ts';

async function owners(store: Store, member: string): Promise<{ present: boolean; owners: string[] }> {
  const rec = await store.read<Partial<RevRecord>>(keys.rev(member));
  if (rec === undefined) return { present: false, owners: [] };
  return {
    present: true,
    owners: Array.isArray(rec.owners) ? rec.owners.filter((o): o is string => typeof o === 'string') : [],
  };
}

export async function eraseUserData(store: Store, phone: string): Promise<void> {
  // As a Person: take this Person out of each member's reverse index, then delete the Person's keys.
  const own = await store.read<Partial<FamilyList>>(keys.fam(phone));
  if (own !== undefined && Array.isArray(own.members)) {
    for (const m of own.members) {
      const member = normalisePhone(m.phone) ?? m.phone;
      const rev = await owners(store, member);
      if (!rev.present) continue;
      const rest = rev.owners.filter((o) => o !== phone);
      if (rest.length === 0) await store.delete(keys.rev(member));
      else await store.write<RevRecord>(keys.rev(member), { v: 1, owners: rest });
    }
  }
  for (const key of [keys.fam, keys.zip, keys.sim, keys.flow, keys.seen, keys.ci, keys.cnt]) {
    await store.delete(key(phone));
  }

  // As a member: take the number out of every list and open check-in that holds it, and erase its
  // consent records, so no copy of the number is left (the block record goes too).
  const member = normalisePhone(phone) ?? phone;
  const rev = await owners(store, member);
  for (const owner of rev.owners) {
    const list = await store.read<Partial<FamilyList>>(keys.fam(owner));
    if (list !== undefined && Array.isArray(list.members) && list.invited !== null && typeof list.invited === 'object') {
      await store.write(keys.fam(owner), forgetPhone(list as FamilyList, member));
    }
    const open = await store.read<Partial<CheckInRecord>>(keys.ci(owner));
    if (open !== undefined && Array.isArray(open.recipients)) {
      await store.write(keys.ci(owner), { ...open, recipients: open.recipients.filter((r) => r.phone !== member) });
    }
  }
  for (const key of [keys.rev, keys.block, keys.rcpt]) {
    await store.delete(key(member));
    if (member !== phone) await store.delete(key(phone));
  }
}
