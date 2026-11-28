# Design Document

## Overview

Blackout Line is a set of pure modules (text cleaning, NWS parsing, alert summary and paging, shelter distance, ZIP and phone validation, family list, check-in planning, command routing, rate windows), a thin I/O layer (tools, flows, invitation and check-in runners, erase) over the kit `Store` and an injected `ChannelAdapter`, and one config file that holds every string, number and list. `createBlackoutLine(deps)` assembles them into an object the Phantom Handset server can load.

Everything lives in `apps/blackout-line`. The design needs no kit change to work, but two small kit amendments are proposed below (K1, K2). Each has a stated fallback, so you can say no to either.

### Decisions (K1, K2, C1 to C8 approved by the owner)

These came up while reading the kit source. None was visible when the requirements were written. All are approved. K1 and K2 are recorded in `.kiro/steering/tech.md`. Each kit amendment needs a kit test and must not change behaviour for existing apps, including Oja Ghost. The "If you say no" column is kept for the record and no longer applies.

| # | Decision | Why | If you say no |
|---|---|---|---|
| K1 | **Kit amendment.** Export `hasStopped(store, phone)` (true only when the kit's user record exists with `subscribed: false`). Change the kit so `STOP` from a number with no record writes `{ subscribed: false }` (today it writes nothing and replies "not subscribed"). Add a kit test. | An invited person who texts `STOP` has never written before, so the kit keeps no record of it. `isSubscribed` is `false` both for "never wrote" and "stopped", so the app cannot tell them apart and could invite that number again. A durable STOP for invitees is the main safeguard for third parties. | The Invitation says `Reply NO to block` and no longer mentions STOP. A STOP is still handled by the kit and the telco, but the app cannot see it for a number that never wrote. Requirements 6.4 and 6.7 change to match. |
| K2 | **Kit amendment.** Add an optional `errorCopy` to `MessageProcessorConfig` (generic, invalid input, unknown tool, tool failed). The kit uses it in `toUserMessage` and `ToolRegistry`. Defaults stay as today. | Five kit-owned texts say "Send HELP for options" (`kit/src/errors.ts`, `kit/src/agent/tool-registry.ts`). They cannot be set through `copy`. Here `HELP` sends a family check-in, so a confused person who follows that text would message their family. | The app catches every error inside its own tools and replies with its own text, so the kit texts are reachable only when the kit itself fails before a tool runs (the store is down). Risk R1 below. |
| C1 to C8 | **Requirement text changes** found during design. Listed in "Requirement changes". | The kit has no `AbortSignal` types in this app, no message id in `ToolContext`, and its `MORE` cannot be steered. | I keep the current requirement text and the design then fails that line. |

Decision D1 of the Oja Ghost design (`llm` and `nextStep` on `HandsetApp`) is already in `phantom-handset/server/apps.ts`, so Blackout Line uses it.

## Architecture

```
Phantom Handset / SMS webhook / USSD webhook
   |  InboundMessage
   v
kit MessageProcessor  (STOP, DELETE, START, MORE, rate limit, formatting, session)
   |  agent.classify(text)               -> BlackoutRuleProvider.classifyIntent  (provider.ts, pure)
   |  buildToolCall(intent, ctx)         -> { tool, input:{phoneNumber, channel, text} }
   v
tool.execute(input)                      (tools.ts: defineTool)
   |  1 read first-use and Simulation records
   |  2 run handler: parse text (commands.ts, zip.ts, phone.ts)  pure
   |       alerts   -> sources.ts (cache, fetchAlerts | demo feed | storm feed) -> nws.ts -> summary.ts -> paging
   |       shelter  -> geo.ts nearestShelter
   |       family   -> family.ts (pure) + invite.ts (I/O)
   |       checkin  -> checkin.ts planCheckIn (pure) + send.ts runCheckIn (I/O)
   |  3 wrap the text with the Simulation marker (marker.ts, the only place)
   v
reply text (string, GSM-7)

Other numbers (only family Invitations and Check_Ins):
   invite.ts / send.ts -> deps.sms.send({ to, text })
```

The app has no scheduler and no webhook. It never sends an unprompted alert.

### File layout (`apps/blackout-line/src`)

| File | Role | Pure |
|---|---|---|
| `app.config.ts` | `blackoutConfig`: ids, codes, User-Agent, limits, menus, word lists, copy, source lines, demo ZIP table, shelter list, config check | yes |
| `text.ts` | `toGsm7`, `collapse`, `cutAtWord` | yes |
| `zip.ts` | `parseZip` | yes |
| `phone.ts` | `normalisePhone`, `lastFour`, `validLabel` | yes |
| `nws.ts` | zod schemas, `parseAlerts`, `activeAlerts`, `formatUntil`, `Alert` type | yes |
| `summary.ts` | `actionText`, `cutAction`, `summariseAlert`, `minBudget`, `planPage`, `renderAlerts` | yes |
| `geo.ts` | `distanceMiles`, `nearestShelter` | yes |
| `family.ts` | `FamilyList` operations: `addMember`, `removeNth`, `confirmPhone`, `declinePhone`, `expire` | yes |
| `checkin.ts` | `planCheckIn`, `checkInText`, `invitationText` | yes |
| `window.ts` | `slide(list, now, windowMs, max)`: sliding window count | yes |
| `commands.ts` | `routeIntent`, `parseFamily` | yes |
| `marker.ts` | `withMarker(text, sim, channel)` | yes |
| `copy.ts` | `fill(template, values)` | yes |
| `keys.ts` | store key builders and record types | yes |
| `feeds.ts` | `demoFeed(zip, now)`, `stormFeed(now)`: NWS-shaped objects built from the clock | yes |
| `sources.ts` | `getAlerts`: Demo_Mode, Simulation, cache, `fetchAlerts` | no |
| `flows.ts` | USSD and SMS menu step machine | no |
| `invite.ts` | `inviteMember`, `answerInvitation` | no |
| `send.ts` | `runCheckIn`, `previewCheckIn` | no |
| `tools.ts` | the tools and `defineTool` | no |
| `erase.ts` | `eraseUserData` | no |
| `provider.ts` | `BlackoutRuleProvider` (an `LlmProvider` with no model) | yes |
| `index.ts` | `createBlackoutLine`, types | no |

Tests are in `apps/blackout-line/test`. Property tests are named `*.pbt.test.ts`, so `pnpm test:pbt` picks them up. The existing `test/smoke.test.ts` stays.

## HandsetApp wiring

```ts
// index.ts
export interface BlackoutLineApp {
  id: 'blackout-line';
  name: 'Blackout Line';
  tools: Tool[];
  intentNames: string[];
  copy: Partial<ProcessorCopy>;
  buildToolCall: NonNullable<MessageProcessorConfig['buildToolCall']>;
  eraseUserData: (phoneNumber: string) => Promise<void>;
  llm: LlmProvider;       // BlackoutRuleProvider
  nextStep: string;       // 'Send MENU for options'
}

export type FetchAlerts = (
  point: { lat: number; lon: number },
  opts: { userAgent: string; timeoutMs: number },
) => Promise<unknown>;
export type LocateZip = (zip: string) => { lat: number; lon: number; state: string } | undefined;
export interface ShelterSource { label: string; shelters: readonly Shelter[] }

export interface BlackoutLineDeps {
  store?: Store;               // default MemoryStore
  clock?: Clock;               // default SystemClock
  sms?: ChannelAdapter;        // family messages. Absent: those tools reply "unavailable" and send nothing
  rateLimiter?: RateLimiter;   // default new RateLimiter({ store, clock })
  logger?: SafeLogger;         // default createLogger()
  fetchAlerts?: FetchAlerts;   // the only network path. Absent: no live data
  locateZip?: LocateZip;       // default: the demo ZIP table in the config
  shelters?: ShelterSource;    // default: the demo list, labelled demo
  demo?: boolean;              // default: fetchAlerts === undefined
}
export function createBlackoutLine(deps?: BlackoutLineDeps): BlackoutLineApp;
```

- `demo` defaults to `true` only when no `fetchAlerts` is given, so the app never shows fixture data as live and never reaches a network by accident. `demo: false` with no `fetchAlerts` gives the "could not check" reply (Requirement 2.12).
- `renderOutput` is omitted. Every tool returns a plain string.
- `ToolCall` is taken from `MessageProcessorConfig['buildToolCall']`, as in `apps.ts` and Oja Ghost.
- `getApps()` after the swap must pass the same `store` and `clock` as the processor, plus an `sms` adapter. The swap is out of scope (D6).
- The type of `timeoutMs` replaces `AbortSignal`: the app's `tsconfig` has `types: []`, so `AbortSignal` and `setTimeout` do not exist there. The production fetcher owns the timer (C2).

### Intents and tools

`intentNames`, in this order: `menu, alerts, next, shelter, checkin_ok, checkin_help, family, simulate, yes, no, choice, freetext`.

| Intent | Tool | What it does |
|---|---|---|
| `menu` | `menu` | root menu, the emergency line, and the command list on SMS |
| `alerts` | `alerts` | Requirements 2, 3, 4 |
| `next` | `alerts_next` | next page of the cached alerts for the saved ZIP |
| `shelter` | `shelter` | Requirement 5 |
| `checkin_ok`, `checkin_help` | `checkin` | Requirement 7 |
| `family` | `family` | `FAMILY ADD`, `LIST`, `REMOVE`, `NAME` (Requirement 6) |
| `yes`, `no` | `consent` | answers to an Invitation |
| `simulate` | `simulate` | Requirement 8 |
| `choice`, `freetext` | `step` | USSD or SMS menu step, typed flow input, or the unrecognised reply |

The intent to tool table is in `blackoutConfig.intentTool`. Every tool has the same input schema:

```ts
const Input = z.object({
  phoneNumber: z.string().min(1).max(20),
  channel: z.enum(['sms', 'ussd', 'web']),
  text: z.string().transform((s) => s.slice(0, 320)),   // never fails
});
```

The schema cannot fail for any message, so the kit's own "That did not work. Send HELP" text is unreachable. `buildToolCall` returns `{ name: intentTool[intent.name], input: { phoneNumber: ctx.phoneNumber, channel: ctx.channel, text: intent.rawMessage } }`. Tools parse `text` again with the pure parser.

`defineTool(name, description, handler)` wraps each handler in this order:

1. Read `bl:seen:<phone>`. If missing, write it and remember to add the first-use line (Requirement 10.10).
2. Read `bl:sim:<phone>`. A record whose `until` has passed is deleted and counts as off.
3. Run `handler({ phone, channel, text, sim, now })` inside `try/catch`. On any error it logs `{ event, messageId-less code }` through the kit logger and returns the config `errorReply` (short, action first, with the Official_Line). A tool therefore never throws into the kit (see K2).
4. Pass the string through `withMarker(text, sim, channel)`. This is the only place the Simulation marker is added (Requirement 8.7).

### Classification (`provider.ts`, `commands.ts`)

`BlackoutRuleProvider.classifyIntent(message)` returns `{ name: routeIntent(message), parameters: {}, rawMessage: message }`. `complete()` returns a fixed short string and is never called. No model is used: the words that send a message to a family or a stranger must not depend on a model's reading. `routeIntent` is pure. It upper-cases, trims, collapses spaces, and drops trailing `.` and `!`, then takes the first match:

1. `^\d{5}(-\d{4})?$`: `alerts`. A ZIP always wins, even inside a flow.
2. First word `ALERTS`, `ALERT` or `WEATHER`: `alerts`. `NEXT`: `next`. `SHELTER`: `shelter`.
3. Whole message equal to one of `config.words.ok` (`OK`, `IM OK`, `I AM OK`): `checkin_ok`. Whole message in `config.words.help` (`HELP`, `NEED HELP`, `I NEED HELP`): `checkin_help`. Whole-message match only, so `ok thanks` sends nothing (Risk R2).
4. First word `FAMILY`: `family`. First word `SIMULATE`, or the whole message `EXIT`: `simulate`.
5. Whole message `YES` or `NO`: `yes` or `no`.
6. `MENU`: `menu`. `0`, `00` or one digit `1` to `5`: `choice`.
7. Otherwise `freetext`.

`routeIntent` never returns `unrecognized`. The `step` tool gives the `unrecognized` reply with 3 examples (Requirement 10.11).

## Data model

All keys start with `bl:`. Records are JSON with `v: 1`. The kit's own keys (`user:`, `pending:`, `session:`, `ratelimit:`) are only read through `isSubscribed` (and `hasStopped` if K1) and through the kit `RateLimiter`.

| Key | Value | Erased by |
|---|---|---|
| `bl:seen:<phone>` | `{ v }` | the Person's DELETE |
| `bl:zip:<phone>` | `{ v, zip, at, offset }` (`offset` = alert page cursor) | the Person's DELETE |
| `bl:sim:<phone>` | `{ v, until }` | the Person's DELETE |
| `bl:flow:<phone>` | `{ v, flow, path: string[], data, exp }` | the Person's DELETE |
| `bl:fam:<owner>` | `FamilyList` | the owner's DELETE; a member's DELETE removes that member |
| `bl:rev:<member>` | `string[]` of owners whose list holds the number (max 20) | the member's DELETE |
| `bl:block:<member>` | `{ v, at }` (set by `NO`) | the member's DELETE |
| `bl:rcpt:<member>` | `{ v, inv: number[] }` Invitation times in the last 24 hours | the member's DELETE |
| `bl:cnt:<owner>` | `{ v, ok: number[], help: number[], inv: number[] }` send times, pruned by window | the owner's DELETE |
| `bl:ci:<owner>` | the last `CheckInRecord` | the owner's DELETE; a member's DELETE removes that member from it |
| `bl:cache:<zip>` | `{ v, at, alerts: Alert[] }` (cleaned, at most 10) | never. Holds no personal data. |

Phone numbers are the number the kit gives (the sender) or E.164 (family members). Keys use only those, a ZIP or a config id, never message text.

```ts
// family.ts
type MemberStatus = 'pending' | 'confirmed' | 'declined' | 'removed';
interface Member { phone: string /* E.164 */; label: string; status: MemberStatus; invitedAt: number }
interface FamilyList {
  v: 1;
  selfLabel?: string;                      // how the Person is named in messages (FAMILY NAME)
  members: Member[];                       // at most 5
  invited: Record<string, number>;         // phone -> last Invitation time, pruned after 7 days
}

// send.ts
interface CheckInRecord {
  v: 1; id: string; kind: 'ok' | 'help'; at: number;
  recipients: { phone: string; status: 'queued' | 'sent' | 'failed'; attempts: number; reason?: 'limited' }[];
}
```

`removed` exists in the type so the planner and the property test handle it. `removeNth` deletes the entry and keeps no tombstone. The 7-day no-repeat comes from `invited`.

The Store has no list, scan or atomic update, so the app assumes one message at a time per phone, which is how the kit processes a number, and accepts a lost update if two requests for the same phone overlap. A member's YES touches other Persons' lists, so two Persons' updates to different keys do not clash, and each write is one key.

## Pure modules

### `text.ts`

`toGsm7(s)`: remove URLs (`https?://\S+`, `www\.\S+`), map curly quotes to `'` and `"`, dashes to `-`, ellipsis to `...`, NFD-decompose and drop combining marks (`e` for `e` with an accent), then keep only characters from the whitelist `A-Z a-z 0-9 space ! " # % & ' ( ) * + , - . / : ; < = > ? @ $ _` and map every other code point (emoji, controls, zero-width, right-to-left marks, the extension characters `[ ] { } \ ^ ~ |`, backtick) to a space. Collapse whitespace and trim. The whitelist is a subset of the kit's `GSM7_CHARS`, so `detectEncoding` returns `GSM-7` for any output. `toGsm7` never throws and is idempotent.

`cutAtWord(s, max)`: cuts at the last space at or before `max`; if that leaves nothing useful, cuts at `max` (never inside a surrogate pair; the input is already ASCII after `toGsm7`).

### `nws.ts`

```ts
type Severity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
interface Alert {
  id: string; event: string; severity: Severity;
  instruction?: string;   // raw, cleaned later
  area?: string;
  expiresAt?: number;     // epoch ms, from `ends` else `expires`
  untilText?: string;     // 'until Fri 9 PM', built from the digits of the alert's own timestamp
}
interface Parsed { alerts: Alert[]; skipped: number; shapeOk: boolean }
parseAlerts(raw: unknown, now: number): Parsed
activeAlerts(alerts: Alert[], now: number, max: number): Alert[]
```

`parseAlerts`: a zod schema accepts `{ features: unknown[] }`. Each feature is checked on its own with a schema for the fields used (`event`, `severity`, `status`, `messageType`, `instruction` nullable, `areaDesc`, `expires`, `ends`, `id`), with unknown fields ignored. A feature that fails is counted in `skipped`. `shapeOk` is `false` when `raw` has no `features` array, or when `features` is not empty and every feature failed (Requirement 2.13). `Test`, `Exercise` and `Draft` statuses and `Cancel` messages are removed here (Requirement 2.2).

`activeAlerts` drops alerts whose `expiresAt <= now`. An alert with no `expires` and no `ends` is kept: when the end is unknown, hiding a possible danger is worse than showing it (C7). It sorts by severity (`Extreme` first), then earliest `expiresAt`, then `id`, and keeps at most `max`.

`formatUntil(iso)` reads the local date and time digits that are written inside the NWS timestamp (`2026-11-20T21:00:00-06:00` gives `until Fri 9 PM`). The weekday comes from `Date.UTC` on those digits, so no time-zone library is needed and the time is in the alert's own zone. A timestamp that does not match the pattern gives no `untilText`.

### `summary.ts`

```ts
interface SummaryCtx {
  sourceLine: string;                       // live, demo or simulation (config)
  officialLine: string;                     // 'Follow official instructions.'
  noInstruction: string;                    // 'NWS gave no instruction.' (demo and simulation have their own wording)
  generic: Record<Severity, string>;        // generic safety line per severity
  minActionChars: number;                   // 40
}

actionText(a: AlertLike, ctx): string
cutAction(action: string, room: number, minChars: number): string
summariseAlert(a: AlertLike, ctx, budget: number): string
minBudget(ctx): number
```

`AlertLike` is every field optional and `unknown`-tolerant: the property test feeds it values the schema would reject, and `summariseAlert` still returns a valid summary.

- `actionText`: `toGsm7(instruction)`. If it is empty (missing, null, or nothing left after cleaning): `${noInstruction} ${generic[severity]}`. A missing or unknown severity uses `generic.Unknown`. The result is never empty.
- Layout: `${action} ${source} ${context...} ${official}`. The tail `${source} ${official}` is always present.
- `tail = source + ' ' + official` is placed first, then the room for the action is `budget - tail.length - 1`.
  - If the action fits in the room, it is used in full. The remaining room is filled with context, in this order: `event`, `area` (first two areas, cut at 40 characters), `untilText`. Each piece is added only if it fits whole. Context sits between the source and the official line.
  - If it does not fit, `cutAction` cuts it to `room - 3` at a word boundary, but never below `minActionChars`. If the word cut would be shorter, it cuts at `room - 3` characters. It appends `...`. No context is added.
- `minBudget(ctx)` is `minActionChars + 3 + 1 + tail.length`. For the live source line that is 110. Config load throws if any channel budget is smaller (Requirement 2.6).
- `summariseAlert` never throws: every field is read through `typeof x === 'string'` checks before use.

Paging (SMS and web):

```ts
planPage(count: number, replyBudget: number, min: number, trailerLen: number): { shown: number; each: number }
renderAlerts(alerts: Alert[], ctx, channel, opts): { text: string; shown: number }
```

- `replyBudget = LIMITS.reply.maxPreferredSegments * LIMITS.sms.gsm7.concatSegment - 1 - LIMITS.reply.nextStepMaxLength` (418), less the Simulation marker length when Simulation is on.
- `planPage` picks the largest `shown <= min(count, 3)` such that `floor((replyBudget - trailer - (shown - 1)) / shown) >= min`, and `each` is that quotient capped at 2 segments (306). `trailer` is the length of `N more alerts. Send NEXT.` when `count > shown`, else 0.
- Examples with the live source and no Simulation: one alert gets 306, two get 209, three get 139. With Simulation on, three may fall to two.
- `renderAlerts` joins summaries with `\n`, appends the trailer, and returns the text. The text is built to fit `replyBudget`, so the kit never truncates it and no summary is cut across a segment.
- USSD: only the top alert is shown, budget `LIMITS.ussd.screenSoftTarget - hint.length - 1`, with the hint `Full text: SMS your ZIP.` (24) appended on a new line. If that budget is below `minBudget`, the hint is dropped and the budget is `screenSoftTarget` less the marker (C6).

### `geo.ts`

`distanceMiles(a, b)`: haversine with Earth radius 3958.8 miles. `nearestShelter(origin, shelters)`: the smallest distance, ties to the lower `id` (string compare), `undefined` for an empty list. A point with a non-finite coordinate is skipped.

### `zip.ts`, `phone.ts`

- `parseZip(s)`: trim, accept `^\d{5}(-\d{4})?$`, return the first 5 digits.
- `normalisePhone(raw)`: strip spaces, dashes, dots and parentheses. `+` followed by 8 to 15 digits is E.164 as given. Exactly 10 digits whose first digit is 2 to 9, or 11 digits starting with `1`, becomes `+1` and the 10 digits. Everything else is `undefined`. Idempotent.
- `lastFour(phone)`: the last 4 digits. `validLabel(s)`: after `toGsm7` and trim, 1 to 20 characters from letters, digits, space, `.`, `'` and `-`, and equal to the input after trimming (so a label with a dropped character is rejected, not silently changed).

### `family.ts`

```ts
type AddResult =
  | { ok: true; list: FamilyList; member: Member }
  | { ok: false; reason: 'invalid_phone' | 'invalid_label' | 'own_number' | 'duplicate' | 'full' | 'recently_invited' };

addMember(l: FamilyList, input: { phone: string; label: string; owner: string; now: number }, cfg): AddResult
removeNth(l: FamilyList, n: number): { ok: true; list } | { ok: false }
confirmPhone(l: FamilyList, phone: string, now: number, cfg): { list: FamilyList; changed: boolean }
declinePhone(l: FamilyList, phone: string): { list: FamilyList; changed: boolean }
expire(l: FamilyList, now: number, cfg): FamilyList
```

- No function mutates its input. A failure returns no list.
- `addMember` normalises the number, compares with the owner's normalised number and with existing members (`duplicate`, whatever the status), checks the size (`full` at 5, counting `pending`, `confirmed` and `declined`), and checks `invited[phone]` against the 7-day no-repeat. The new member is `pending` with `invitedAt = now`.
- `confirmPhone` changes only a `pending` member whose `invitedAt + inviteTtlMs > now`. A confirmed member stays confirmed.
- `expire` turns `pending` members older than 7 days into `declined` and prunes `invited` entries older than 7 days. It runs whenever a list is read.
- Invariant (optional property): size at most 5, no two members with the same number, no member equal to the owner.

### `checkin.ts`

```ts
planCheckIn(owner: string, members: Member[], subscribed: ReadonlySet<string>): string[]
checkInText(kind: 'ok' | 'help', sender: string, cfg): string
invitationText(asker: string, cfg): string
```

`planCheckIn` normalises every number (including the owner's and the subscribed set's), keeps a member only when its status is `confirmed`, its normalised number is valid, it is not the owner, it is in `subscribed`, and it has not appeared before. The result is in list order. This is the function the required property checks, with the I/O runner on top.

`checkInText` and `invitationText` fill config templates (Requirement 7.6, 6.4). `sender` is the Person's `selfLabel` or `Contact ending <last4>`. The `HELP` text starts with the action: `Try to call {sender} now. {sender} says: I need help. If it is an emergency call {emergency}. Reply STOP to stop these messages.` With two 20-character names it is 144 characters, one segment.

### `window.ts`

`slide(times, now, windowMs, max)` returns `{ allowed, times }`: it drops times at or before `now - windowMs`, allows when fewer than `max` remain, and appends `now` only when allowed. Used for the per-Person hourly caps and the Invitation counts.

### `marker.ts`

`withMarker(text, sim, channel)`: when `sim` is false it returns `text`. On SMS and web it returns `SIMULATION ONLY. ${text} Not real. Send SIMULATE OFF to end.` On USSD it returns `SIMULATION ONLY\n${text}`; the root screen shows `0 Exit` in place of Back (D5, C4). `markerReserve(channel)` returns the number of characters the marker adds, so budgets can be reduced before a summary is built.

## Alerts (`sources.ts`)

`getAlerts(zip, ctx)` returns `{ kind: 'alerts', alerts, ageMs?, sourceLine } | { kind: 'none', sourceLine } | { kind: 'unknown_zip' } | { kind: 'unavailable' }`. Order:

1. **Simulation on:** `parseAlerts(stormFeed(now), now)`. No `locateZip`, no cache, no network. Source line: simulation.
2. **Demo_Mode:** `locateZip(zip)`; `undefined` gives `unknown_zip`. Otherwise `parseAlerts(demoFeed(zip, now), now)`; a ZIP with no demo feed gives `none`. Source line: demo. `fetchAlerts` is not called.
3. **Live:** `locateZip(zip)`; `undefined` gives `unknown_zip`. Read `bl:cache:<zip>`. If it is younger than `cacheMs` (2 minutes), use it without a note. Otherwise round the point to 2 decimals and call `fetchAlerts(point, { userAgent, timeoutMs: 8000 })` inside `try/catch`. `parseAlerts` runs on the result. When `shapeOk` is false, or the call threw, it is a failure: if the cache is at most `staleMaxMs` (15 minutes) old, return it with `ageMs`; otherwise return `unavailable`. On success, write the cache with the cleaned alerts and return them.

The feeds in `feeds.ts` are functions of the clock, so their `expires` is always in the future and a demo does not go stale. They build objects in the NWS GeoJSON shape. `demoFeed` has two ZIPs: one with two alerts (one with an instruction, one with `instruction: null`) and one with none. `stormFeed` has a fictional severe storm with an instruction, for Simulation. Text in the feeds is fictional (Requirements 3.3 and 8.5).

The `alerts` tool then: validates the ZIP, saves `bl:zip` (ZIP, time, offset 0), maps the result to a reply with `renderAlerts` or a fixed template:

| Result | Reply (all end with the Official_Line, config text) |
|---|---|
| alerts | Alert summaries, the page trailer, and the age when `ageMs` is set (`Checked 6 min ago.`) |
| none | `No active alerts found for {zip} as of {time}. {source}. This is not a guarantee of safety.` The time is the app clock in UTC (`14:05 UTC`). |
| unknown_zip | `ZIP {zip} is not covered by this demo line yet. Check the digits. Listen to local radio or call local officials.` |
| unavailable | `Could not check alerts for {zip}. Listen to local radio or call local officials. Send {zip} to try again.` It never says "no alerts". |

`alerts_next` reads `bl:zip`, takes the cached alerts (a fresh read through `getAlerts`), skips `offset` alerts, renders the next page, and advances `offset`. With no saved ZIP it asks for one. After the last page it says there are no more alerts.

## Shelter

The `shelter` tool takes the ZIP in the message, or `bl:zip`, or asks for one. In Simulation it uses `locateZip(zip) ?? config.simulation.point`. Otherwise `locateZip(zip)`; `undefined` gives the same not-covered reply. It calls `nearestShelter` on `deps.shelters.shelters`. The reply is `Go to {name}, {address}. {distance} miles. {label} Call 211 or local officials for real shelters. {official}`, where `label` is `deps.shelters.label` (default `DEMO shelter list, not real. Do not travel to it.`). A distance over `shelterMaxMiles` (50) gives `No demo shelter is near {zip}.` with the label and the Official_Line. No wording says a shelter is open.

The demo list (`app.config.ts`) has 9 entries in 3 areas (near Houston, Miami and New Orleans). Names are `Demo Shelter HOU-1` style, addresses are `100 Example St` style, and the points are near the area's demo ZIPs. Nothing matches a real place.

## Demo ZIP table

`blackoutConfig.demoZips` is a `Record<string, { lat, lon, state, source }>` that holds only ZIPs whose point has been verified (owner decision: fewer correct entries over about 100 guessed ones). It must hold the two demo-feed ZIPs and the 3 shelter areas, and it grows only as entries are verified. No entry is written from memory. `locateZip` defaults to a lookup in this table, and the tools only ever call the injected `locateZip` (Requirement 2.16). Points are rounded to 2 decimals.

The source is the public-domain Census ZCTA gazetteer. Fetching it needs the owner's approval, so the table task is gated on that answer (tasks.md, task 4.1). A wrong point would return alerts for the wrong place, so each entry records its `source` (file name and year), and a test checks every entry is a valid 5-digit ZIP with a latitude in 17 to 72 and a longitude in -180 to -65 and a non-empty `source`. Tests and the property tests never use this table: they inject a fake `locateZip` with fictional points. The table is labelled in code and README as demo coverage, not full US coverage.

## Family, invitations and check-ins

### `family` tool

| Message | Effect |
|---|---|
| `FAMILY` or `FAMILY LIST` | the list: `1 Mom confirmed ..0123` (label, status, last 4 digits) |
| `FAMILY ADD <phone> <label>` | `parseFamily` takes the longest run of tokens made of `+ 0-9 ( ) . -` as the phone and the rest as the label. `inviteMember` runs. |
| `FAMILY REMOVE <n>` | `removeNth`; the number is removed from `bl:rev` and from the open `bl:ci` record; no message is sent |
| `FAMILY NAME <label>` | sets `selfLabel` |

### `inviteMember(deps, owner, phone, label)` (`invite.ts`)

1. Read the list, run `expire`.
2. Normalise the number. Check `bl:block:<member>` and (K1) `hasStopped`. If either holds, reply `That number cannot be added. Try another.` and add nothing. The reply does not say why.
3. Check the owner's counters (`bl:cnt`, `inv`, 5 per 24 hours) and the recipient's (`bl:rcpt`, 2 per 24 hours). If either is full: `Too many invitations today. Try again tomorrow.` and nothing is queued.
4. `addMember`. On `ok: false`, reply with the reason's short text.
5. Check the kit rate limiter for the recipient in the `outbound` direction.
6. Write the list, then `bl:rev:<member>` (owner added; refused when it already holds 20 owners), then send the Invitation through `sms.send`. If the send returns `ok: false` or throws, roll back (remove the member and the reverse entry) and reply `Could not send the invitation. Try again later.`
7. On success, write both counters and reply `Invitation sent to {label}. They must reply YES before they get your messages.`

The Invitation text: `{asker} asked to add this number to a family safety list on Blackout Line (38500). You would get their I'm OK and I need help texts. Reply YES to agree. Reply NO to block. If you do nothing, nothing is sent.` With K1 the text says `Reply NO or STOP to block`. Without K1 it stops at `Reply NO to block`. It is GSM-7, has no alert text, no location and no link, and is at most 2 segments. `asker` is the owner's `selfLabel`, or `Contact ending <last4>`.

### `consent` tool (`answerInvitation`)

`YES`: read `bl:rev:<sender>`. For each owner, load the list, `expire`, `confirmPhone`. Write each list that changed. Send each changed owner `{label} replied YES. They will get your OK and HELP messages.`, one SMS, ignoring failure. Reply to the member: `Done. You will get check-ins from {n} contact(s). Reply STOP at any time to stop.` With no live Invitation: `Nothing to confirm. Send MENU for options.`

`NO`: write `bl:block:<sender>`, run `declinePhone` on every owner in `bl:rev`, and reply `Done. You will not get these messages. Send MENU for options.` Owners are not messaged. A later `YES` finds no live Invitation.

A member who replies `YES` has written to the line, so the kit has created `user:<phone>` with `subscribed: true`. If they later send `STOP`, `isSubscribed` is `false` and `planCheckIn` drops them (Requirement 6.11). If they send `START`, they are eligible again, which is their own choice.

### `runCheckIn(deps, owner, kind, ctx)` (`send.ts`)

1. Read the list, `expire`. Read `isSubscribed` for each `confirmed` member into a `Set`. `recipients = planCheckIn(...)`.
2. Read `bl:ci:<owner>`. If its `kind` equals this kind and `now - at < dedupeMs` (30 s), this is a repeat: reuse the record and add any recipient not yet in it as `queued`. Otherwise this is a new Check_In: check the Person's cap with `slide` (3 `ok` or 6 `help` per hour). If the cap is full, reply with the limit text (for `help`, still starting with the emergency line) and stop. If allowed, write `bl:cnt`, then write a new record with every recipient `queued`.
3. The record is written before any send, so a crash leaves `queued` entries instead of nothing.
4. For each recipient whose status is not `sent`: check the kit `rateLimiter.check(recipient, 'outbound')`. If it refuses, mark `failed` with `reason: 'limited'` and continue. Otherwise try `sms.send` up to 3 times (a thrown error counts as a failed try). On `ok`, mark `sent` and write the record at once. After 3 failed tries mark `failed`.
5. Build the reply from the counts: `Sent to {sent} of {n} people.` plus `{x} did not get it.` when some failed, plus `{p} have not said YES yet.` when members are pending, plus the Official_Line. For `help` the reply starts with `If you are in danger call 911.`
6. Log the check-in id, the counts and the masked numbers. No text and no label.

The dedupe window stands in for the inbound message id, which `ToolContext` does not carry (C3). A second `OK` within 30 seconds, from a double press or a webhook retry, finishes unsent recipients and sends nothing to a recipient already `sent`. A deliberate second `OK` after 30 seconds is a new Check_In and is counted against the hourly cap.

At-least-once limit: if the process stops after `sms.send` returns `ok` and before the record is written, that member may be sent a second message on a repeat. This is stated in the README and in Requirement 7.5.

`previewCheckIn` (Simulation) runs steps 1 and 5 only, names the labels that would be sent to, and says nothing was sent. It does not touch `bl:ci` or `bl:cnt`, and it never calls `sms`.

## Simulation (`simulate` tool)

`SIMULATE` writes `bl:sim:<phone>` with `until = now + 60 minutes` and replies `Simulation on for 60 min. Send a ZIP for a fake storm alert. Send SIMULATE OFF to end.` (then the marker is added by `withMarker`). `SIMULATE OFF` or `EXIT` deletes the record and replies `Simulation ended. These were not real alerts.` without the marker, since Simulation is now off; this one reply is built with a forced marker-free path, and the test asserts it. A record past `until` is deleted in `defineTool`, and the next reply carries no marker.

While Simulation is on: `alerts` and `shelter` use the storm feed (above), `checkin` calls `previewCheckIn`, `family` still works on the Person's own list (it sends an Invitation to a real number, so `FAMILY ADD` in Simulation replies `Not available in simulation. Send SIMULATE OFF first.` and sends nothing), and `consent` answers normally.

## Flows (`flows.ts`)

The kit lets tools read `conversationState` but not write it, so the app keeps its own record at `bl:flow:<phone>`, with `exp = now + LIMITS.ussd.sessionTimeoutMs`, renewed on every step. An expired record counts as none. Only picks are stored, so a timeout never sends a Check_In or an Invitation (Requirement 10.4).

`step` order: `0` pops one step (or, with no flow and Simulation on, exits Simulation, D5); `00` clears the flow and shows the root menu; if a flow is active the text goes to its step; with no flow a digit `1` to `5` starts a flow; anything else gets the `unrecognized` reply with `77002`, `SHELTER`, `OK`.

| Flow | Screens |
|---|---|
| root | `1 Alerts  2 Shelter  3 I'm OK  4 I need help  5 Family`, with `Emergency? Call 911. Follow official instructions.` |
| `alerts` | `Send your 5-digit ZIP` (typed), then the result (terminal) |
| `shelter` | uses the saved ZIP, else asks for it (typed), then the result (terminal) |
| `ok`, `help` | `Send I'M OK to {n} people?` or `Send HELP to {n} people?` with `1 Send  2 Cancel`, then the result. With no eligible member, the result at once (Requirement 7.9). |
| `family` | `1 List  2 Add  3 Remove  4 My name`. `2` asks `Number then name, e.g. 2025550123 Mom` (typed). `3` asks for the list number. `4` asks for the name. |

Menus are built with `renderMenuScreens(options, { title: 'Blackout Line', backLabel: 'Back', menuLabel: 'Menu' })[0]`. The longest planned screen is the root with the emergency line, about 121 characters. The USSD alert screen is at most 140 (see Paging). On SMS and web the same flows run and the Person replies with a digit.

`MENU` on SMS and web replies with the command list (`ZIP`, `SHELTER`, `OK`, `HELP`, `FAMILY`, `SIMULATE`), the statement that this line does not replace emergency services, `Call 911 in an emergency.`, and the Official_Line (Requirement 10.10).

## Language and copy

`blackoutConfig.copy` is one flat `Messages` object of `{slot}` templates, English only, typed so a missing key is a compile error. `fill(template, values)` is pure. Values are already cleaned: labels through `validLabel`, NWS text through `toGsm7`. `processorCopy` and `nextStep` come from the config (`nextStep: 'Send MENU for options'`, 21 characters). The processor copy fields (`stopped`, `notSubscribed`, `deleted`, `resubscribed`, `unrecognized`, `nothingMore`, `done`) are GSM-7 and at most `LIMITS.reply.errorMaxLength`. A startup `checkConfig()` throws when any template is not GSM-7 or too long, any budget is below `minBudget`, any source line or the User-Agent fails its rule, or any text names `HELP` as a way to get options.

The User-Agent is `BlackoutLine/1.0 (GhostLineKit open source)`. No name, email, phone or URL of a person.

## Privacy, STOP and DELETE

- Logs use only the kit `SafeLogger`: events, message lengths and counts, masked numbers. Not message text, alert text, labels or ZIPs.
- `eraseUserData(phone)`:
  1. As a Person: read `bl:fam:<phone>`. For each member, remove `phone` from `bl:rev:<member>` (delete the key when empty). Delete `bl:fam`, `bl:zip`, `bl:sim`, `bl:flow`, `bl:seen`, `bl:ci` and `bl:cnt` for the phone.
  2. As a member: read `bl:rev:<phone>`. For each owner, load the list, remove every member with that number, remove `invited[phone]`, write it back. Remove the number from the owner's `bl:ci` recipients. Delete `bl:rev`, `bl:block` and `bl:rcpt` for the phone (D1: the block record goes too).
  Every step tolerates a missing record, so a second call changes nothing. The kit then holds only its own rate state for the number.
- STOP is handled by the kit. `planCheckIn`, `inviteMember` and every Person-level send check `isSubscribed` (and `hasStopped` under K1), so a stopped Person sends nothing and a stopped member receives nothing.
- Tool input is validated by zod. Message text is data: no key, code or query is built from it. Family numbers are normalised before they reach a key.
- The NWS call receives only a point rounded to 2 decimals and the generic User-Agent. No number, ZIP or user id.

## Properties and tests

All property tests use fast-check, import only pure modules (or the runners with in-memory fakes), and run under `pnpm test:pbt`. A counterexample is kept as a named regression example with a comment.

**Generators** (`test/gen.ts`):

- `genText`: strings from a pool that includes newlines, tabs, URLs, curly quotes, accents, emoji, right-to-left marks, null characters, `[ ] { } \ ^ ~ |`, very long runs, and the empty string.
- `genAlert`: an `AlertLike` whose every field is `undefined`, `null`, a number, or `genText`. `instruction` is missing or `null` in about a third of cases. Severity is any of the five values or garbage.
- `genCtx`: a `sourceLine` from live, demo and simulation, and the real Official_Line.
- `genBudget`: `fc.integer({ min: minBudget(ctx), max: 700 })` with `minBudget` itself over-weighted.
- `genPhone`: one of several written forms of a handful of base numbers (`+12025550123`, `(202) 555-0123`, `202.555.0123`, `12025550123`), plus invalid strings.
- `genFamily`: members with those phones, all four statuses, labels from a small pool, and sometimes the owner's own number.

| # | Property | Requirement | How it is checked |
|---|---|---|---|
| P1 | **An alert summary never drops its action or its source** | 11.1 | For `genAlert`, `genCtx`, `genBudget`: `s = summariseAlert(a, ctx, budget)`. Assert: `s.length <= budget`; `detectEncoding(s) === 'GSM-7'`; `s` contains `ctx.sourceLine` and `ctx.officialLine`; with `act = actionText(a, ctx)`, `s.startsWith(act)` when `act` fits the room, else `s.startsWith(act.slice(0, 40))` and the next characters are `...` or the cut is a prefix of `act`; `act` is never empty; when the instruction cleans to a non-empty string that fits, `s` contains it in full. A second property drives `renderAlerts` with 1 to 6 alerts and asserts the reply is at most `replyBudget`, that each shown summary satisfies the same checks, and that nothing shown was cut across a segment boundary (`splitMessage` of the reply gives at most 3 segments). |
| P2 | **A check-in reaches each family member exactly once** | 11.2 | In-memory store, `TestClock`, a recording fake `ChannelAdapter` with a scripted number of failures per recipient (0 to 2, within the 3 tries), kit `user:` records written for the subscribed numbers. Run `runCheckIn` for `genFamily`, 1 to 3 times within the dedupe window. Assert for each recipient that the count of successful sends is 1 when it is in `planCheckIn`'s result, and 0 for every other number (pending, declined, removed, unsubscribed, the owner, a different written form of a number already sent to). The same property asserts that `planCheckIn` has no duplicates and keeps list order. |
| P3 | The User-Agent is generic | 11.3, 4.3 | Example test on the config string: no `@`, no run of 7 or more digits, matches `^[A-Za-z]+/\d+(\.\d+)* \([A-Za-z ]+\)$`. |
| P4 | Every reply in Simulation carries the marker | 11.3, 8.7 | Example test: Simulation on, drive each intent (`menu`, `alerts`, `next`, `shelter`, `checkin_ok`, `checkin_help`, `family`, `simulate`, `yes`, `no`, `choice`, `freetext`, plus a forced tool error) on SMS and USSD, and assert `SIMULATION ONLY` in each reply, and the screen at most 140 characters on USSD. The one reply that ends Simulation is asserted to say `Simulation ended`. |

Optional properties (Requirement 11.4): `nearestShelter` is at most as far as every other Shelter; family operations keep the size at most 5 with no duplicate number and no owner; `normalisePhone` is idempotent and its output matches `^\+\d{8,15}$`; `toGsm7` is idempotent and always GSM-7; `slide` never allows more than `max` in a window; every template in the config is GSM-7 and fits its channel. Example tests: the router on a table of 30 messages (including `ok thanks` giving `freetext`), the fixture against `parseAlerts` (Requirement 3.6), the DELETE sweep (a Person and a member leave no `bl:` key naming the number), `fetchAlerts` not called in Demo_Mode and Simulation, and one scripted walkthrough: `ALERTS`, ZIP, `NEXT`, `SHELTER`, `FAMILY ADD`, the member's `YES`, `OK`, `SIMULATE`, ZIP, `OK`.

## Requirement changes

Approved and applied to `requirements.md` (Decision D7). The table is kept for the record.

| # | Requirement | Change | Reason |
|---|---|---|---|
| C1 | 2.7 | Replace "offer Reply MORE (kit behaviour)" with a page of whole summaries and `N more alerts. Send NEXT.`, and say each alert has at most 2 segments and a page at most 3. | The kit's `MORE` continues the text it truncated, so it can split a summary and put the source in a later message. |
| C2 | 1.5, 2.12 | `fetchAlerts` options are `{ userAgent, timeoutMs }`, not `signal`. The injected function owns the timeout. | The app has no `AbortSignal` or timer types. |
| C3 | 7.3, 7.4, 11.2 | Replace "same inbound message id" with "the same kind of Check_In from the same Person within 30 seconds". | `ToolContext` has no message id. A kit change to add it would be a third amendment. |
| C4 | 8.3 | On USSD the marker is `SIMULATION ONLY` on the first line. `0 Exit` shows on the root screen. | `0` means Back inside flows, so a global `0 Exit` would clash. |
| C5 | 6.4, 6.7 | Follow K1. With K1 as written; without K1, drop `or STOP` and the STOP clause of 6.7. | See K1. |
| C6 | 10.5 | The USSD hint `Full text: SMS your ZIP.` is kept when it fits and dropped otherwise (always dropped in Simulation). | A 140-character screen holds the source and the official line (66 characters) and about 43 of action, with 24 left for the hint. |
| C7 | 2.2 | An alert with neither `expires` nor `ends` is kept. | Hiding a possible danger is worse than showing it. |
| C8 | 3.1 | Fixtures are TypeScript functions of the clock that return NWS-shaped objects, not static files. | Static `expires` dates would expire before the demo. |

## Requirements traceability

| Requirement | Where |
|---|---|
| 1 Boundary, drop-in | HandsetApp wiring, file layout, deps |
| 2 Alerts | `nws.ts`, `summary.ts`, `sources.ts`, alerts table, P1 |
| 3 Demo mode | `feeds.ts`, `sources.ts` step 2, `demo` default |
| 4 NWS request rules | `checkConfig`, `sources.ts` step 3, P3 |
| 5 Shelter | `geo.ts`, Shelter section, demo list |
| 6 Family and consent | `family.ts`, `invite.ts`, consent tool, K1 |
| 7 Check-ins | `checkin.ts`, `send.ts`, `window.ts`, P2 |
| 8 Simulation | `marker.ts`, `simulate` tool, `feeds.ts`, P4 |
| 9 Privacy | Privacy section, `erase.ts`, kit logger |
| 10 UX and USSD | Flows, paging, `checkConfig`, K2 |
| 11 Tests | Properties table |

## Risks

- **R1.** If K2 is declined, a failure in the kit before a tool runs (the store is down) shows "Send HELP for options", and a person who follows it sends `HELP` to their family. The check-in itself is rate-limited and clearly labelled, so the cost is a false alarm.
- **R2.** A person who replies `OK` to acknowledge a reply sends an "I'm OK" to their family. One step on SMS was approved (D3). Mitigations: the router matches the whole message only, no app reply ends with a prompt to send `OK`, the reply tells the Person exactly who was sent a message, and 3 `OK` per hour is the cap.
- **R3.** The kit's `RateLimiter.outbound` limit is 10 per minute per number and shares its record with that number's inbound state. It is a coarse guard. The per-day Invitation limit and the hourly caps do the real work and live in `bl:rcpt` and `bl:cnt`.
- **R4.** A 140-character USSD screen holds only about 43 to 50 characters of action when the live source line and the official line are both kept. The full text is on SMS. A second screen is not possible because the kit sends one screen per request.
- **R5.** The demo ZIP table covers only the ZIPs that could be verified. A real ZIP outside it gets the not-covered reply, never "no alerts". A full table later needs only a different `locateZip`.
- **R6.** Lost updates under concurrent requests for the same phone or the same family list (no atomic Store operation). Accepted for v1.
- **R7.** NWS asks clients to give contact details in the User-Agent. This design keeps it generic by your decision (D6e).
