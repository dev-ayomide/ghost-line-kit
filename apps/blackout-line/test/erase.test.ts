// Task 10.2 (required): the DELETE sweep. A number can be a Person (it owns a list) and a member (it is
// on other people's lists). Erasing it must leave no copy of the number in anything the app keeps,
// must not touch anyone else's data, and a second call must change nothing.
import { TestClock } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { createBlackoutLine } from '../src/index.ts';
import { keys, type FamilyList } from '../src/keys.ts';
import { FakeSms, SpyStore, recordingLogger, say, START_MS } from './helpers.ts';

const OWNER = '+12025550101';
const OTHER = '+12025550102';
const MOM = '+13105551000'; // confirmed
const DAD = '+13105551001'; // pending
const SAM = '+13105551002'; // said NO

async function world() {
  const store = new SpyStore();
  const clock = new TestClock(START_MS);
  const sms = new FakeSms();
  const app = createBlackoutLine({ store, clock, sms, logger: recordingLogger() });
  const as = (phone: string, text: string, channel: 'sms' | 'ussd' = 'sms') => say(app, text, channel, phone);
  const kitSees = (phone: string) => store.write(`user:${phone}`, { subscribed: true });

  await as(OWNER, 'FAMILY NAME Ada');
  await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
  await as(OWNER, 'FAMILY ADD 310 555 1001 Dad');
  await as(OWNER, 'FAMILY ADD 310 555 1002 Sam');
  await as(OTHER, 'FAMILY ADD 310 555 1000 Mum'); // a second Person has Mom too
  await kitSees(MOM);
  await as(MOM, 'YES'); // confirmed on both lists
  await kitSees(SAM);
  await as(SAM, 'NO'); // declined, and blocked for everyone
  await as(OWNER, 'OK'); // an open check-in record and counters
  await as(OWNER, '77002'); // a saved ZIP
  await as(OWNER, 'SIMULATE'); // a Simulation flag (a command, so it ends any flow: start the flow after it)
  await as(OWNER, 'MENU', 'ussd');
  await as(OWNER, '1', 'ussd'); // a USSD flow record
  return { app, store, as, kitSees, sms };
}

/** Everything the app holds, as one text, so a number cannot hide in a key or a value. */
async function everything(store: SpyStore): Promise<string> {
  return JSON.stringify(await store.dump());
}

describe('erasing a Person', () => {
  it('removes every key of the Person and every copy of the number, and keeps other people\'s data', async () => {
    const { app, store } = await world();
    const before = await store.dump();
    for (const key of [keys.fam, keys.zip, keys.sim, keys.flow, keys.seen, keys.ci, keys.cnt]) {
      expect(before[key(OWNER)], key(OWNER)).toBeDefined(); // the world really holds them
    }
    const otherList = before[keys.fam(OTHER)];

    await app.eraseUserData(OWNER);

    const after = await store.dump();
    for (const key of [keys.fam, keys.zip, keys.sim, keys.flow, keys.seen, keys.ci, keys.cnt]) {
      expect(after[key(OWNER)], key(OWNER)).toBeUndefined();
    }
    // The Person's number is in no key and no value any more.
    expect(await everything(store)).not.toContain(OWNER);
    expect(await everything(store)).not.toContain(OWNER.slice(2)); // the digits without +1

    // The reverse index no longer points at the Person. Mom is still on the other Person's list.
    expect(after[keys.rev(DAD)]).toBeUndefined();
    expect(after[keys.rev(SAM)]).toBeUndefined();
    expect(after[keys.rev(MOM)]).toEqual({ v: 1, owners: [OTHER] });
    expect(after[keys.fam(OTHER)]).toEqual(otherList);

    // Sam's NO belongs to Sam: erasing someone who invited him does not unblock him for everyone else.
    expect(after[keys.block(SAM)]).toBeDefined();
  });

  it('a second erase changes nothing', async () => {
    const { app, store } = await world();
    await app.eraseUserData(OWNER);
    const once = JSON.stringify(await store.dump());
    await app.eraseUserData(OWNER);
    expect(JSON.stringify(await store.dump())).toBe(once);
  });

  it('after the sweep the person starts again from nothing', async () => {
    const { app, as } = await world();
    await app.eraseUserData(OWNER);
    expect(await as(OWNER, 'FAMILY LIST')).toContain('No family yet.');
    expect(await as(OWNER, 'MENU')).not.toContain('SIMULATION');
    expect(await as(OWNER, 'NEXT')).toContain('Send a 5-digit US ZIP'); // the saved ZIP is gone
  });

  it('a number with nothing stored is erased without error and without writing', async () => {
    const { app, store } = await world();
    const before = JSON.stringify(await store.dump());
    await app.eraseUserData('+12025559999');
    expect(JSON.stringify(await store.dump())).toBe(before);
  });
});

describe('erasing a member', () => {
  it('removes the number from every list, every Invitation record and the open check-in, and leaves the other members alone', async () => {
    const { app, store } = await world();
    const before = await store.dump();
    const ownerBefore = before[keys.fam(OWNER)] as FamilyList;
    expect(ownerBefore.members.map((m) => m.label)).toEqual(['Mom', 'Dad', 'Sam']);
    expect(Object.keys(ownerBefore.invited)).toContain(MOM);

    await app.eraseUserData(MOM);

    const after = await store.dump();
    const ownerAfter = after[keys.fam(OWNER)] as FamilyList;
    expect(ownerAfter.members.map((m) => m.label)).toEqual(['Dad', 'Sam']);
    expect(ownerAfter.members).toEqual(ownerBefore.members.filter((m) => m.label !== 'Mom')); // the others are unchanged
    expect(Object.keys(ownerAfter.invited).sort()).toEqual([DAD, SAM].sort());
    expect(ownerAfter.selfLabel).toBe('Ada');
    expect((after[keys.fam(OTHER)] as FamilyList).members).toEqual([]);

    const ci = after[keys.ci(OWNER)] as { recipients: { phone: string }[] };
    expect(ci.recipients.map((r) => r.phone)).not.toContain(MOM);

    expect(after[keys.rev(MOM)]).toBeUndefined();
    expect(after[keys.block(MOM)]).toBeUndefined();
    expect(after[keys.rcpt(MOM)]).toBeUndefined();
    expect(await everything(store)).not.toContain(MOM);
    expect(await everything(store)).not.toContain(MOM.slice(2));

    // The Person's own data is untouched.
    expect(after[keys.zip(OWNER)]).toEqual(before[keys.zip(OWNER)]);
    expect(after[keys.rev(DAD)]).toEqual(before[keys.rev(DAD)]);
  });

  it('a second erase changes nothing', async () => {
    const { app, store } = await world();
    await app.eraseUserData(MOM);
    const once = JSON.stringify(await store.dump());
    await app.eraseUserData(MOM);
    expect(JSON.stringify(await store.dump())).toBe(once);
  });

  it('erasing a number that said NO removes its block, so it can be invited again', async () => {
    const { app, store, as, sms } = await world();
    expect(await as(OTHER, 'FAMILY ADD 310 555 1002 Samuel')).toContain('That number cannot be added.');
    await app.eraseUserData(SAM);
    const after = await store.dump();
    expect(after[keys.block(SAM)]).toBeUndefined();
    expect(after[keys.rcpt(SAM)]).toBeUndefined();
    expect(await everything(store)).not.toContain(SAM);
    const sentBefore = sms.sent.length;
    expect(await as(OTHER, 'FAMILY ADD 310 555 1002 Samuel')).toContain('Invitation sent to Samuel.');
    expect(sms.sent).toHaveLength(sentBefore + 1);
  });

  it('a member who has no confirmation left gets no later check-in', async () => {
    const { app, as, sms } = await world();
    await app.eraseUserData(MOM);
    const before = sms.sent.length;
    expect(await as(OTHER, 'OK')).toContain('Nobody was sent your message.');
    expect(sms.sent).toHaveLength(before);
  });
});

describe('a number that is both a Person and a member', () => {
  it('is erased from both roles at once', async () => {
    const { app, store, as } = await world();
    await as(OTHER, 'FAMILY ADD 202 555 0101 Ada'); // OTHER lists OWNER as a member
    expect(JSON.stringify(await store.dump())).toContain(OWNER);
    await app.eraseUserData(OWNER);
    expect(await everything(store)).not.toContain(OWNER);
    expect((await store.dump())[keys.rev(OWNER)]).toBeUndefined();
    expect(((await store.dump())[keys.fam(OTHER)] as FamilyList).members.map((m) => m.label)).toEqual(['Mum']);
  });
});
