// P2 (required): every check-in reaches each family member exactly once.
// First half: the planner (pure). Second half: the runner, with a fake SMS channel and a clock.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { planCheckIn } from '../src/checkin.ts';
import { runCheckIn } from '../src/send.ts';
import { keys, type Member } from '../src/keys.ts';
import { genFamily } from './gen.ts';
import { makeDeps } from './helpers.ts';

/** US numbers only (the generator's numbers): 10 digits, or 11 starting with 1, area code 2 to 9. */
export function canonUs(s: string): string | undefined {
  const d = s.replace(/\D/g, '');
  if (/^[2-9]\d{9}$/.test(d)) return `+1${d}`;
  if (/^1[2-9]\d{9}$/.test(d)) return `+${d}`;
  return undefined;
}

/** An independent model of who is eligible: confirmed, valid, not the owner, subscribed, once each, in list order. */
export function reference(owner: string, members: readonly Member[], subscribed: readonly string[]): string[] {
  const known = new Set(subscribed);
  const ownerCanon = canonUs(owner);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of members) {
    const c = canonUs(m.phone);
    if (m.status !== 'confirmed' || c === undefined || c === ownerCanon || !known.has(c) || seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}

describe('P2 (planner): each eligible family member exactly once, and no one else', () => {
  it('matches the reference model for any family', () => {
    fc.assert(
      fc.property(genFamily, ({ owner, members, subscribed }) => {
        const planned = planCheckIn(owner, members, new Set(subscribed));
        expect(planned).toEqual(reference(owner, members, subscribed));
        // Exactly once: no duplicates.
        expect(new Set(planned).size).toBe(planned.length);
        // Only confirmed, subscribed, non-owner members, in E.164.
        for (const phone of planned) {
          expect(phone).toMatch(/^\+\d{8,15}$/);
          expect(phone).not.toBe(owner);
          expect(subscribed).toContain(phone);
        }
      }),
    );
  });

  it('never includes a pending, declined or removed member', () => {
    fc.assert(
      fc.property(genFamily, ({ owner, members, subscribed }) => {
        const planned = new Set(planCheckIn(owner, members, new Set(subscribed)));
        const confirmed = new Set(members.filter((m) => m.status === 'confirmed').map((m) => canonUs(m.phone)));
        for (const phone of planned) expect(confirmed.has(phone)).toBe(true);
      }),
    );
  });

  it('does not change its input and gives the same answer twice', () => {
    fc.assert(
      fc.property(genFamily, ({ owner, members, subscribed }) => {
        const frozen = structuredClone(members);
        const set = new Set(subscribed);
        const a = planCheckIn(owner, members, set);
        const b = planCheckIn(owner, members, set);
        expect(a).toEqual(b);
        expect(members).toEqual(frozen);
        expect([...set]).toEqual(subscribed.filter((s, i) => subscribed.indexOf(s) === i));
      }),
    );
  });

  it('example: one number written three ways, a pending member, the owner and a stopped number', () => {
    const owner = '+12025550123';
    const members: Member[] = [
      { phone: '(310) 555-0188', label: 'Mom', status: 'confirmed', invitedAt: 0 },
      { phone: '+13105550188', label: 'Mom again', status: 'confirmed', invitedAt: 0 },
      { phone: '310.555.0188', label: 'Mom thrice', status: 'confirmed', invitedAt: 0 },
      { phone: '617 555 0147', label: 'Dad', status: 'pending', invitedAt: 0 },
      { phone: '202-555-0123', label: 'Me', status: 'confirmed', invitedAt: 0 },
      { phone: '415-555-0101', label: 'Sam', status: 'confirmed', invitedAt: 0 },
      { phone: '713-555-0164', label: 'Nana', status: 'declined', invitedAt: 0 },
    ];
    // Sam sent STOP, so is not in the subscribed set.
    expect(planCheckIn(owner, members, new Set(['+13105550188', '+16175550147', '+12025550123']))).toEqual([
      '+13105550188',
    ]);
  });
});

// ---- the runner ----------------------------------------------------------------------------------

const OWNER = '+12025550123';
const MOM = '+13105550188';
const DAD = '+16175550147';

async function setup(members: Member[], subscribed: string[], owner = OWNER) {
  const made = makeDeps();
  await made.store.write(keys.fam(owner), { v: 1, members, invited: {} });
  for (const p of subscribed) await made.store.write(`user:${p}`, { subscribed: true });
  return made;
}

const confirmed = (phone: string, label: string): Member => ({ phone, label, status: 'confirmed', invitedAt: 0 });

describe('P2 (runner): a check-in is sent to each eligible member exactly once', () => {
  it('holds for any family, any repeats inside the window, and sends that fail up to twice', () => {
    return fc.assert(
      fc.asyncProperty(
        genFamily,
        fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 6 }),
        fc.integer({ min: 1, max: 3 }),
        fc.boolean(),
        fc.constantFrom<'ok' | 'help'>('ok', 'help'),
        async ({ owner, members, subscribed }, failures, runs, throwOnFail, kind) => {
          const { deps, clock, sms } = await setup(members, subscribed, owner);
          const eligible = reference(owner, members, subscribed);
          eligible.forEach((phone, i) => sms.failuresLeft.set(phone, failures[i % failures.length] ?? 0));
          sms.throwOnFail = throwOnFail;

          for (let i = 0; i < runs; i += 1) {
            await runCheckIn(deps, owner, kind, false);
            clock.advance(5_000); // still inside the 30-second window: a repeat, not a new check-in
          }

          const counts = sms.countsByNumber();
          // Exactly one successful send to each eligible member, and to nobody else.
          expect([...counts.keys()].sort()).toEqual([...eligible].sort());
          for (const phone of eligible) expect(counts.get(phone)).toBe(1);
          for (const call of sms.calls) expect(eligible).toContain(call.to);
        },
      ),
    );
  });

  it('an unreachable member ends failed with no successful send, and the reply says so', async () => {
    const { deps, sms, store } = await setup([confirmed(MOM, 'Mom'), confirmed(DAD, 'Dad')], [MOM, DAD]);
    sms.failuresLeft.set(DAD, 99);
    const reply = await runCheckIn(deps, OWNER, 'ok', false);
    expect(sms.countsByNumber().get(MOM)).toBe(1);
    expect(sms.countsByNumber().has(DAD)).toBe(false);
    expect(sms.calls.filter((c) => c.to === DAD)).toHaveLength(3); // three tries, then failed
    expect(reply).toContain('Sent to 1 of 2 people.');
    expect(reply).toContain('1 did not get it.');
    expect(reply.endsWith('Follow official instructions.')).toBe(true);
    const rec = (await store.read(keys.ci(OWNER))) as { recipients: { phone: string; status: string }[] };
    expect(rec.recipients.find((r) => r.phone === DAD)?.status).toBe('failed');
  });

  it('a retry inside the window finishes the failed member and does not repeat the sent one', async () => {
    const { deps, sms, clock } = await setup([confirmed(MOM, 'Mom'), confirmed(DAD, 'Dad')], [MOM, DAD]);
    sms.failuresLeft.set(DAD, 3); // fails all three tries on the first run
    await runCheckIn(deps, OWNER, 'ok', false);
    clock.advance(5_000);
    await runCheckIn(deps, OWNER, 'ok', false);
    expect(sms.countsByNumber().get(MOM)).toBe(1);
    expect(sms.countsByNumber().get(DAD)).toBe(1);
  });

  it('an OK and a HELP inside the window are two check-ins', async () => {
    const { deps, sms, clock } = await setup([confirmed(MOM, 'Mom')], [MOM]);
    await runCheckIn(deps, OWNER, 'ok', false);
    clock.advance(1_000);
    await runCheckIn(deps, OWNER, 'help', false);
    expect(sms.sent.map((m) => m.to)).toEqual([MOM, MOM]);
    expect(sms.sent[0]?.text).toContain("says: I'm OK");
    expect(sms.sent[1]?.text.startsWith('Try to call Contact ending 0123 now.')).toBe(true);
  });

  it('a second OK after the window is a new check-in that counts toward 3 an hour', async () => {
    const { deps, sms, clock } = await setup([confirmed(MOM, 'Mom')], [MOM]);
    const replies: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      replies.push(await runCheckIn(deps, OWNER, 'ok', false));
      clock.advance(31_000);
    }
    expect(sms.countsByNumber().get(MOM)).toBe(3);
    expect(replies[2]).toContain('Sent to 1 of 1 people.');
    expect(replies[3]).toContain('Too many OK messages this hour.');
    expect(replies[3]).toContain('Follow official instructions.');
    // After an hour the window has slid.
    clock.advance(3_600_000);
    await runCheckIn(deps, OWNER, 'ok', false);
    expect(sms.countsByNumber().get(MOM)).toBe(4);
  });

  it('HELP allows 6 an hour, and a refused HELP still starts with the emergency line', async () => {
    const { deps, sms, clock } = await setup([confirmed(MOM, 'Mom')], [MOM]);
    let last = '';
    for (let i = 0; i < 7; i += 1) {
      last = await runCheckIn(deps, OWNER, 'help', false);
      clock.advance(31_000);
    }
    expect(sms.countsByNumber().get(MOM)).toBe(6);
    expect(last.startsWith('If you are in danger call 911.')).toBe(true);
    expect(last).toContain('Too many HELP messages this hour.');
  });

  it('a recipient over the kit outbound limit is not sent to, and HELP still starts with the emergency line', async () => {
    const { deps, sms } = await setup([confirmed(MOM, 'Mom')], [MOM]);
    for (let i = 0; i < 10; i += 1) await deps.rateLimiter.check(MOM, 'outbound');
    const reply = await runCheckIn(deps, OWNER, 'help', false);
    expect(sms.calls).toHaveLength(0);
    expect(reply.startsWith('If you are in danger call 911.')).toBe(true);
    expect(reply).toContain('Sent to 0 of 1 people.');
    expect(reply).toContain('1 did not get it.');
  });

  it('with nobody to send to, nothing is sent, nothing counts, and HELP starts with the emergency line', async () => {
    const { deps, sms, store } = await setup(
      [{ phone: MOM, label: 'Mom', status: 'pending', invitedAt: 0 }, confirmed(DAD, 'Dad')],
      [], // Dad has not written to the line, so is not subscribed
    );
    const reply = await runCheckIn(deps, OWNER, 'help', false);
    expect(sms.calls).toHaveLength(0);
    expect(reply.startsWith('If you are in danger call 911. Nobody was sent your message.')).toBe(true);
    expect(await store.read(keys.ci(OWNER))).toBeUndefined();
    expect(await store.read(keys.cnt(OWNER))).toBeUndefined();
  });

  it('a member who sent STOP is not sent to', async () => {
    const { deps, sms, store } = await setup([confirmed(MOM, 'Mom'), confirmed(DAD, 'Dad')], [MOM, DAD]);
    await store.write(`user:${DAD}`, { subscribed: false });
    await runCheckIn(deps, OWNER, 'ok', false);
    expect([...sms.countsByNumber().keys()]).toEqual([MOM]);
  });

  it('logs counts and a masked number, never the message text or a label', async () => {
    const { deps, logger } = await setup([confirmed(MOM, 'Mom')], [MOM]);
    await runCheckIn(deps, OWNER, 'ok', false);
    const text = JSON.stringify(logger.lines);
    expect(text).not.toContain('Mom');
    expect(text).not.toContain("I'm OK");
    expect(text).toContain('CHECKIN_OK 1 of 1');
  });
});
