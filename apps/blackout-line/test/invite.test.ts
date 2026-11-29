// Task 8.4 (required): the consent and abuse design for family messages (decision D1).
// A number gets one Invitation and nothing else until it replies YES. NO blocks it for everyone.
// Limits: 5 members per person, 5 Invitations a day per person, 2 a day per number, 7-day expiry
// and no repeat, and a stopped number is never invited.
import { detectEncoding, formatReply, MemoryStore, TestClock } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { blackoutConfig } from '../src/app.config.ts';
import { confirmPhone } from '../src/family.ts';
import { createBlackoutLine } from '../src/index.ts';
import { keys, type CountRecord, type FamilyList } from '../src/keys.ts';
import { FakeSms, SpyStore, recordingLogger, say, START_MS } from './helpers.ts';

const DAY = 86_400_000;
const OWNER = '+12025550101';
const OWNER_2 = '+12025550102';
const OWNER_3 = '+12025550103';

/** Member numbers: +1 310 555 1000, 1001, ... Written as FAMILY ADD would take them. */
const num = (i: number): string => `+1310555${1000 + i}`;
const typed = (i: number): string => `310 555 ${1000 + i}`;

function rig() {
  const store = new SpyStore();
  const clock = new TestClock(START_MS);
  const sms = new FakeSms();
  const app = createBlackoutLine({ store, clock, sms, logger: recordingLogger() });
  const as = (phone: string, text: string) => say(app, text, 'sms', phone);
  /** What the kit does when a number sends its first message: it records the number as subscribed. */
  const kitSees = (phone: string) => store.write(`user:${phone}`, { subscribed: true });
  const to = (phone: string) => sms.sent.filter((m) => m.to === phone);
  return { app, store, clock, sms, as, kitSees, to };
}

describe('Invitation: one message, with the consent wording', () => {
  it('names who asked, what the line is, what the person will get, and how to answer', async () => {
    const { as, to } = rig();
    expect(await as(OWNER, 'FAMILY ADD 310 555 1000 Mom')).toContain('Invitation sent to Mom.');
    const invitation = to(num(0));
    expect(invitation).toHaveLength(1);
    const text = invitation[0]?.text ?? '';
    // Who asked: no label yet, so the last 4 digits of the number.
    expect(text.startsWith('Contact ending 0101 asked to add this number')).toBe(true);
    expect(text).toContain('Blackout Line (38500)');
    expect(text).toContain("You would get their I'm OK and I need help texts.");
    expect(text).toContain('Reply YES to agree.');
    expect(text).toContain('Reply NO or STOP to block.');
    expect(text).toContain('If you do nothing, nothing is sent.');
  });

  it('names the person by their own label once they set one', async () => {
    const { as, to } = rig();
    await as(OWNER, 'FAMILY NAME Ada');
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    expect(to(num(0))[0]?.text.startsWith('Ada asked to add this number')).toBe(true);
  });

  it('is GSM-7, fits two segments, and carries no alert text, location or link', async () => {
    const { as, to } = rig();
    await as(OWNER, '77002'); // the Person has a saved ZIP and has seen an alert
    await as(OWNER, 'FAMILY NAME Ada');
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    const text = to(num(0))[0]?.text ?? '';
    expect(detectEncoding(text)).toBe('GSM-7');
    expect(formatReply(text, { channel: 'sms', continueConversation: false }).segments.length).toBeLessThanOrEqual(2);
    expect(text).not.toMatch(/https?:|www\.|\.com|\.gov/i);
    expect(text).not.toContain('77002');
    expect(text).not.toMatch(/Source:|Warning|Advisory|DEMO|Harris|County/);
    expect(text).not.toContain(OWNER);
  });

  it('is sent once, and a pending member gets nothing else, not even a check-in', async () => {
    const { as, kitSees, sms, to } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    await kitSees(num(0)); // even a number the kit knows is subscribed
    expect(await as(OWNER, 'OK')).toContain('Nobody was sent your message.');
    expect(await as(OWNER, 'HELP')).toContain('Nobody was sent your message.');
    expect(to(num(0))).toHaveLength(1);
    expect(sms.sent).toHaveLength(1);
  });
});

describe('YES and NO', () => {
  it('YES confirms for every Person with a live Invitation, tells each of them, and then a check-in reaches the member once', async () => {
    const { as, kitSees, sms, to } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    await as(OWNER_2, 'FAMILY ADD 310 555 1000 Mum');
    await kitSees(num(0));
    expect(await as(num(0), 'YES')).toContain('You will get check-ins from 2 contact(s).');
    expect(sms.sent.filter((m) => m.to === OWNER)[0]?.text).toBe('Mom replied YES. They will get your OK and HELP messages.');
    expect(sms.sent.filter((m) => m.to === OWNER_2)[0]?.text).toBe('Mum replied YES. They will get your OK and HELP messages.');
    expect(await as(OWNER, 'FAMILY LIST')).toContain('1 Mom confirmed ..1000');

    expect(await as(OWNER, 'OK')).toContain('Sent to 1 of 1 people.');
    expect(to(num(0)).filter((m) => m.text.includes("says: I'm OK"))).toHaveLength(1);
  });

  it('YES from a number nobody invited does nothing', async () => {
    const { as, sms } = rig();
    expect(await as(num(3), 'YES')).toContain('Nothing to confirm.');
    expect(sms.sent).toHaveLength(0);
  });

  it('NO declines the member and blocks the number for every other Person', async () => {
    const { as, kitSees, sms, to, store } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    await kitSees(num(0));
    expect(await as(num(0), 'NO')).toContain('You will not get these messages.');
    expect(await as(OWNER, 'FAMILY LIST')).toContain('1 Mom declined ..1000');
    expect(await store.read(keys.block(num(0)))).toBeDefined();

    // Another Person cannot invite the number. The refusal does not say why.
    const refused = await as(OWNER_2, 'FAMILY ADD 310 555 1000 Mum');
    expect(refused).toContain('That number cannot be added. Try another.');
    expect(refused).not.toMatch(/block|stop|declin/i);
    expect(await as(OWNER_2, 'FAMILY LIST')).toContain('No family yet.');
    expect(to(num(0))).toHaveLength(1);

    // And a check-in does not reach the declined member.
    expect(await as(OWNER, 'OK')).toContain('Nobody was sent your message.');
    expect(sms.sent.filter((m) => m.text.includes("says: I'm OK"))).toHaveLength(0);
  });

  it('a later YES after NO confirms nothing', async () => {
    const { as, kitSees } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    await kitSees(num(0));
    await as(num(0), 'NO');
    expect(await as(num(0), 'YES')).toContain('Nothing to confirm.');
    expect(await as(OWNER, 'FAMILY LIST')).toContain('declined');
  });

  it('a member who sent STOP is not sent check-ins, and START brings them back', async () => {
    const { as, kitSees, store, to } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    await kitSees(num(0));
    await as(num(0), 'YES');
    await store.write(`user:${num(0)}`, { subscribed: false }); // what the kit writes on STOP
    expect(await as(OWNER, 'OK')).toContain('Nobody was sent your message.');
    await store.write(`user:${num(0)}`, { subscribed: true }); // START
    expect(await as(OWNER, 'HELP')).toContain('Sent to 1 of 1 people.');
    expect(to(num(0)).filter((m) => m.text.includes('I need help'))).toHaveLength(2); // the invitation text and the HELP
  });
});

describe('limits', () => {
  it('a sixth member is refused, and nothing is sent for it', async () => {
    const { as, sms } = rig();
    for (let i = 0; i < 5; i += 1) expect(await as(OWNER, `FAMILY ADD ${typed(i)} Kin${i}`)).toContain('Invitation sent');
    expect(sms.sent).toHaveLength(5);
    expect(await as(OWNER, `FAMILY ADD ${typed(5)} Kin5`)).toContain('Your list is full (5).');
    expect(sms.sent).toHaveLength(5);
  });

  it('a Person can send 5 Invitations in a day, and the sixth is refused until the day has passed', async () => {
    const { as, sms, clock, store } = rig();
    for (let i = 0; i < 5; i += 1) await as(OWNER, `FAMILY ADD ${typed(i)} Kin${i}`);
    await as(OWNER, 'FAMILY REMOVE 5'); // room on the list, so only the daily limit can stop the next one
    expect(await as(OWNER, `FAMILY ADD ${typed(5)} Kin5`)).toContain('Too many invitations today. Try again tomorrow.');
    expect(sms.sent).toHaveLength(5);
    const counts = (await store.read<CountRecord>(keys.cnt(OWNER)))?.inv ?? [];
    expect(counts).toHaveLength(5); // the refused one was not counted
    clock.advance(DAY + 1000);
    expect(await as(OWNER, `FAMILY ADD ${typed(5)} Kin5`)).toContain('Invitation sent');
    expect(sms.sent).toHaveLength(6);
  });

  it('one number gets at most 2 Invitations a day from all Persons together', async () => {
    const { as, sms, to, clock } = rig();
    expect(await as(OWNER, 'FAMILY ADD 310 555 1000 Mom')).toContain('Invitation sent');
    expect(await as(OWNER_2, 'FAMILY ADD 310 555 1000 Mum')).toContain('Invitation sent');
    const third = await as(OWNER_3, 'FAMILY ADD 310 555 1000 Mama');
    expect(third).toContain('Too many invitations today. Try again tomorrow.');
    expect(to(num(0))).toHaveLength(2);
    expect(await as(OWNER_3, 'FAMILY LIST')).toContain('No family yet.'); // nothing was queued
    clock.advance(DAY + 1000);
    expect(await as(OWNER_3, 'FAMILY ADD 310 555 1000 Mama')).toContain('Invitation sent');
    expect(sms.sent).toHaveLength(3);
  });

  it('an Invitation expires after 7 days: the member is declined and a late YES confirms nothing', async () => {
    const { as, kitSees, clock } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    await kitSees(num(0));
    clock.advance(7 * DAY - 1);
    expect(await as(OWNER, 'FAMILY LIST')).toContain('1 Mom pending ..1000');
    clock.advance(1);
    expect(await as(OWNER, 'FAMILY LIST')).toContain('1 Mom declined ..1000');
    expect(await as(num(0), 'YES')).toContain('Nothing to confirm.');
    expect(await as(OWNER, 'OK')).toContain('Nobody was sent your message.');
  });

  it('confirmPhone itself refuses an Invitation that has run out, even if the list was not settled first', () => {
    const list: FamilyList = {
      v: 1,
      members: [{ phone: num(0), label: 'Mom', status: 'pending', invitedAt: START_MS }],
      invited: { [num(0)]: START_MS },
    };
    const cfg = blackoutConfig.limits;
    expect(confirmPhone(list, num(0), START_MS + 7 * DAY - 1, cfg).changed).toBe(true);
    expect(confirmPhone(list, num(0), START_MS + 7 * DAY, cfg)).toEqual({ list, changed: false });
  });

  it('the same Person cannot invite the same number again for 7 days, even after removing it', async () => {
    const { as, to, clock } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    clock.advance(DAY);
    expect(await as(OWNER, 'FAMILY REMOVE 1')).toContain('Removed Mom.');
    clock.advance(DAY);
    expect(await as(OWNER, 'FAMILY ADD 310 555 1000 Mom')).toContain('You invited that number recently. Try again in 7 days.');
    expect(to(num(0))).toHaveLength(1);
    clock.advance(5 * DAY - 1);
    expect(await as(OWNER, 'FAMILY ADD 310 555 1000 Mom')).toContain('You invited that number recently.');
    clock.advance(1);
    expect(await as(OWNER, 'FAMILY ADD 310 555 1000 Mom')).toContain('Invitation sent');
    expect(to(num(0))).toHaveLength(2);
  });
});

describe('who can be invited', () => {
  it('a number that sent STOP, even before it ever wrote, is never invited, and the refusal does not say why', async () => {
    const { as, sms, store } = rig();
    await store.write(`user:${num(0)}`, { subscribed: false }); // what the kit writes for a STOP from an unknown number (K1)
    const reply = await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    expect(reply).toContain('That number cannot be added. Try another.');
    expect(reply).not.toMatch(/stop|unsubscribed/i);
    expect(sms.sent).toHaveLength(0);
    expect(await as(OWNER, 'FAMILY LIST')).toContain('No family yet.');
  });

  it('a number the kit has never seen can be invited: consent comes from the YES', async () => {
    const { as, sms } = rig();
    expect(await as(OWNER, 'FAMILY ADD 310 555 1000 Mom')).toContain('Invitation sent');
    expect(sms.sent).toHaveLength(1);
  });

  it('refuses your own number, a number already on the list (written another way), a bad number and a bad name', async () => {
    const { as, sms } = rig();
    expect(await as(OWNER, 'FAMILY ADD (202) 555-0101 Me')).toContain('That is your own number.');
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    expect(await as(OWNER, 'FAMILY ADD +1 (310) 555-1000 Mama')).toContain('That number is already on your list.');
    expect(await as(OWNER, 'FAMILY ADD 12345 Sam')).toContain('That number is not valid.');
    expect(await as(OWNER, `FAMILY ADD ${typed(1)} ${'N'.repeat(21)}`)).toContain('Use a name of 1 to 20 letters or digits.');
    expect(await as(OWNER, `FAMILY ADD ${typed(1)}`)).toContain('Use a name of 1 to 20 letters or digits.');
    expect(sms.sent).toHaveLength(1);
  });
});

describe('a failed send is rolled back', () => {
  it.each([
    ['returns not-ok', false],
    ['throws', true],
  ])('when the channel %s, the member, the reverse index and the counters are put back', async (_label, throws) => {
    const { as, sms, store } = rig();
    sms.failuresLeft.set(num(0), 1);
    sms.throwOnFail = throws;
    const failed = await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    expect(failed).toContain('Could not send the invitation. Try again later.');
    expect(await as(OWNER, 'FAMILY LIST')).toContain('No family yet.');
    expect(await store.read(keys.rev(num(0)))).toBeUndefined();
    expect(await store.read(keys.rcpt(num(0)))).toBeUndefined();
    expect((await store.read<CountRecord>(keys.cnt(OWNER)))?.inv ?? []).toHaveLength(0);

    // Trying again works, and counts exactly one Invitation.
    expect(await as(OWNER, 'FAMILY ADD 310 555 1000 Mom')).toContain('Invitation sent');
    expect((await store.read<CountRecord>(keys.cnt(OWNER)))?.inv ?? []).toHaveLength(1);
    expect(sms.sent).toHaveLength(1);
  });

  it('without an sms channel, nothing is added and the Person is told', async () => {
    const store = new MemoryStore();
    const app = createBlackoutLine({ store, clock: new TestClock(START_MS), logger: recordingLogger() });
    const reply = await say(app, 'FAMILY ADD 310 555 1000 Mom', 'sms', OWNER);
    expect(reply).toContain('Family messages are not available now.');
    expect(reply).toContain(blackoutConfig.officialLine);
    expect(await say(app, 'FAMILY LIST', 'sms', OWNER)).toContain('No family yet.');
  });
});

describe('the list belongs to one Person', () => {
  it('FAMILY LIST shows the last 4 digits and never the full number, and another Person sees nothing of it', async () => {
    const { as } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    const list = await as(OWNER, 'FAMILY LIST');
    expect(list).toContain('..1000');
    expect(list).not.toContain('3105551000');
    expect(list).not.toContain(num(0));
    expect(await as(OWNER_2, 'FAMILY LIST')).toContain('No family yet.');
  });

  it('a removed member gets no later check-in, not even a repeat of one still open', async () => {
    const { as, kitSees, to, clock } = rig();
    await as(OWNER, 'FAMILY ADD 310 555 1000 Mom');
    await kitSees(num(0));
    await as(num(0), 'YES');
    await as(OWNER, 'OK');
    expect(to(num(0)).filter((m) => m.text.includes("says: I'm OK"))).toHaveLength(1);
    await as(OWNER, 'FAMILY REMOVE 1');
    clock.advance(5000); // inside the 30-second window
    expect(await as(OWNER, 'OK')).toContain('Nobody was sent your message.');
    expect(to(num(0)).filter((m) => m.text.includes("says: I'm OK"))).toHaveLength(1);
  });
});
