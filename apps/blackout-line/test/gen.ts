// Shared fast-check generators for the blackout-line property tests.
import fc from 'fast-check';
import { blackoutConfig, summaryCtx, type SourceKind } from '../src/app.config.ts';
import type { Member, MemberStatus } from '../src/keys.ts';
import type { Alert, Severity } from '../src/nws.ts';
import { minBudget, type AlertLike, type SummaryCtx } from '../src/summary.ts';

const SENTENCES: readonly string[] = [
  'Move to higher ground now.\nDo not drive through flood water.',
  'Visit https://weather.gov/safety or www.example.com for more.',
  'Take cover \u2014 \u201Cnow\u201D \u2018please\u2019 \u2026',
  'Caf\u00E9 na\u00EFve r\u00E9sum\u00E9 \u00E0 la carte',
  'Stay inside \uD83C\uDF2A\uFE0F\uD83D\uDE28 and away from windows.',
  'Right to left \u202Eevil\u202C text \u200F and zero width \u200B space',
  'null \u0000 byte, tab\there, and\r\nline breaks',
  '[brackets] {braces} \\ back-slash ^ caret ~ tilde | pipe `tick`',
  '\u0645\u0631\u062D\u0628\u0627 \u05E9\u05DC\u05D5\u05DD \u4F60\u597D',
  '',
  '    ',
  'x'.repeat(1500),
];

const WORDS: readonly string[] = [
  'Move',
  'to',
  'higher',
  'ground',
  'now.',
  'Avoid',
  'flooded',
  'roads,',
  'thunderstorm',
  'Understand',
  'evacuation',
  'immediately',
  'AVOID',
  'Do',
  'not',
  'drive',
];

/** Alert text with newlines, tabs, URLs, curly quotes, accents, emoji, right-to-left marks, very long text and the empty string. */
export const genText: fc.Arbitrary<string> = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom(...SENTENCES) },
  { weight: 4, arbitrary: fc.string({ unit: 'binary', maxLength: 300 }) },
  { weight: 4, arbitrary: fc.array(fc.constantFrom(...WORDS), { minLength: 1, maxLength: 70 }).map((w) => w.join(' ')) },
  { weight: 1, arbitrary: fc.stringMatching(/^[a-z]{150,400}$/) },
  { weight: 1, arbitrary: fc.string({ unit: 'grapheme', maxLength: 120 }) },
);

/** A field that may be missing, null, a number, or any text. */
const genField: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 1, arbitrary: fc.constant(undefined) },
  { weight: 1, arbitrary: fc.constant(null) },
  { weight: 1, arbitrary: fc.integer() },
  { weight: 6, arbitrary: genText },
);

const SEVERITIES: readonly Severity[] = ['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'];

/** An alert whose every field may be wrong. `instruction` is missing or null in about a third of cases. */
export const genAlert: fc.Arbitrary<AlertLike | null | undefined> = fc.oneof(
  {
    weight: 30,
    arbitrary: fc.record({
      event: genField,
      severity: fc.oneof(fc.constantFrom(...SEVERITIES), genField),
      instruction: fc.oneof(
        { weight: 1, arbitrary: fc.constant(undefined) },
        { weight: 1, arbitrary: fc.constant(null) },
        { weight: 1, arbitrary: fc.constant('   ') },
        { weight: 4, arbitrary: genText },
      ),
      area: genField,
      untilText: genField,
    }),
  },
  { weight: 1, arbitrary: fc.constant(null) },
  { weight: 1, arbitrary: fc.constant(undefined) },
);

/** An alert in the shape `renderAlerts` takes (text fields are strings, but may be hostile). */
export const genRealAlert: fc.Arbitrary<Alert> = fc
  .record({
    id: fc.string({ minLength: 1, maxLength: 8 }),
    event: genText,
    severity: fc.constantFrom(...SEVERITIES),
    instruction: fc.option(genText, { nil: undefined }),
    area: fc.option(genText, { nil: undefined }),
    untilText: fc.option(genText, { nil: undefined }),
  })
  .map((a) => {
    const out: Alert = { id: a.id, event: a.event, severity: a.severity };
    if (a.instruction !== undefined) out.instruction = a.instruction;
    if (a.area !== undefined) out.area = a.area;
    if (a.untilText !== undefined) out.untilText = a.untilText;
    return out;
  });

export const SOURCE_KINDS: readonly SourceKind[] = ['live', 'demo', 'simulation'];

export const genKind: fc.Arbitrary<SourceKind> = fc.constantFrom(...SOURCE_KINDS);

export const genCtx: fc.Arbitrary<SummaryCtx> = genKind.map((k) => summaryCtx(blackoutConfig, k));

/** A summary setting and a budget that is never below its minimum. The minimum itself is over-weighted. */
export const genCtxAndBudget: fc.Arbitrary<{ ctx: SummaryCtx; budget: number }> = genCtx.chain((ctx) => {
  const min = minBudget(ctx);
  return fc
    .oneof(
      { weight: 2, arbitrary: fc.constant(min) },
      { weight: 1, arbitrary: fc.constant(min + 1) },
      { weight: 5, arbitrary: fc.integer({ min, max: 700 }) },
    )
    .map((budget) => ({ ctx, budget }));
});

// ---- phones and families -------------------------------------------------------------------

const BASES: readonly string[] = ['2025550123', '3105550188', '6175550147', '4155550101', '7135550164'];

function forms(d: string): string[] {
  const a = d.slice(0, 3);
  const b = d.slice(3, 6);
  const c = d.slice(6);
  return [`+1${d}`, `(${a}) ${b}-${c}`, `${a}.${b}.${c}`, `1${d}`, `+1 ${a} ${b} ${c}`, d, `${a}-${b}-${c}`];
}

/** A phone number written in one of several forms, or an invalid string. */
export const genPhone: fc.Arbitrary<string> = fc.oneof(
  {
    weight: 8,
    arbitrary: fc
      .tuple(fc.constantFrom(...BASES), fc.nat(6))
      .map(([base, i]) => forms(base)[i] ?? base),
  },
  { weight: 1, arbitrary: fc.constantFrom('12345', 'abc', '', '+0123456789', '555-0123', '+44 20 7946 0958') },
);

const LABELS: readonly string[] = ['Mom', 'Dad', 'Sam', 'Aunt Lee', "O'Neil", 'Nana'];
const STATUSES: readonly MemberStatus[] = ['pending', 'confirmed', 'declined', 'removed'];

export const genMember: fc.Arbitrary<Member> = fc.record({
  phone: genPhone,
  label: fc.constantFrom(...LABELS),
  status: fc.oneof({ weight: 3, arbitrary: fc.constant<MemberStatus>('confirmed') }, fc.constantFrom(...STATUSES)),
  invitedAt: fc.integer({ min: 0, max: 1_000_000 }),
});

export interface GenFamily {
  /** The Person, in E.164. */
  owner: string;
  /** Members as written, with duplicates, other written forms, and sometimes the owner's own number. */
  members: Member[];
  /** Numbers (E.164) the kit knows as subscribed. */
  subscribed: string[];
}

/** A family list with duplicates, other written forms, all four statuses, and sometimes the owner's own number. */
export const genFamily: fc.Arbitrary<GenFamily> = fc
  .tuple(fc.constantFrom(...BASES), fc.array(genMember, { maxLength: 8 }), fc.array(fc.constantFrom(...BASES), { maxLength: 6 }), fc.boolean())
  .map(([ownerBase, members, subscribedBases, addOwner]) => {
    const owner = `+1${ownerBase}`;
    const list = addOwner ? [...members, { phone: forms(ownerBase)[1] ?? ownerBase, label: 'Me', status: 'confirmed' as const, invitedAt: 0 }] : members;
    return { owner, members: list, subscribed: subscribedBases.map((b) => `+1${b}`) };
  });
