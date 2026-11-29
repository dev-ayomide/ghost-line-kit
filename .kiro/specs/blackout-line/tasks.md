# Implementation Plan: blackout-line

## Overview

This plan builds `apps/blackout-line` in this order:

1. **Kit amendments first** (K1 `hasStopped` and a durable STOP, K2 `errorCopy`), each with a required kit test.
2. **App scaffold and config**, then the **pure modules** with the required property tests P1 (alert summary keeps action and source) and P2 (each family member exactly once) and the required User-Agent test.
3. Then the **I/O layer**: alert sources, invitations, check-in runner, tools, flows, Simulation, `eraseUserData` and `createBlackoutLine`, with the required Simulation marker test.
4. A checkpoint, then the **phantom-handset change** (swap the Blackout Line stand-in) as its own group, then the README notes.

Required tests: **P1**, **P2**, **P3** (User-Agent), **P4** (Simulation marker), the two kit tests for K1 and K2, and, promoted from optional after the spec audit, **7.3** (alert sources: `fetchAlerts` is never called in Demo_Mode or Simulation, and a failed check is never "no alerts"), **8.4** (invitations: the consent and abuse limits) and **10.2** (the DELETE sweep). Every other test is marked `*` and is optional. Requirement 11.8 is covered by P4 (Simulation) and 7.3 (Demo_Mode).

The app imports only from `@ghostline/kit`, `zod` and relative files. `zod` for `apps/blackout-line` is recorded in `.kiro/steering/tech.md` (2026-11-21). No other dependency is added. The app reads no environment variable. No test calls a network. No task edits `docs/kiro-log.md`.

**Status:** tasks 1.1 to 12.1, 13.1 to 13.4 and 15.1 are done, and so are 7.3, 8.4 and 10.2 (promoted to required after the spec audit). The optional tasks still skipped are 3.2, 4.3, 6.5, 9.5 and 11.2, and group 14. Task 4.1 was unblocked by the owner's answer (option 2, see the end of this file).

Run each test file with `pnpm vitest run <path>`. Property tests are named `*.pbt.test.ts`, so `pnpm test:pbt` finds them.

## Tasks

### 1. Kit amendments: K1 `hasStopped` and K2 `errorCopy`

Both amendments are approved (2026-11-21). Each needs a kit test and must not change behaviour for existing apps, including Oja Ghost. If an existing test fails because of an amendment, stop and ask the owner. Do not edit that test.

- [x] 1.1 K1: export `hasStopped` and make STOP durable
  - In `kit/src/subscription.ts` add `hasStopped(store, phoneNumber)`: `true` only when `user:<phone>` exists and `subscribed === false`. It never writes and lets a `StoreError` propagate. `isSubscribed` is unchanged
  - In `kit/src/processor.ts`, `handleKeyword('STOP')`: when there is no user record, write `{ subscribed: false }` and still return `copy.notSubscribed` (the reply text does not change). The existing branch for a subscribed user is unchanged. START and DELETE are unchanged
  - Add `export { hasStopped } from './subscription.js';` to `kit/src/index.ts`
  - _Requirements: blackout-line 6.7, 6.11; design K1_
- [x] 1.2 Write the required test `kit/test/stop-record.test.ts`
  - With `kit/test/processor-helpers.ts`: a number with no record sends STOP, then `hasStopped` is `true`, `isSubscribed` is `false`, and the reply is still `DEFAULT_PROCESSOR_COPY.notSubscribed`. A second STOP gives the same reply
  - A later ordinary message from that number is ignored (no reply), as for any unsubscribed number. START then makes `isSubscribed` `true` and `hasStopped` `false`
  - Sequence for a number that wrote first: message, STOP, START, DELETE. `hasStopped` is `false`, `true`, `false`, `false`. After DELETE no `user:` record exists
  - A number that never wrote has `hasStopped` `false`. A store whose `read` rejects makes `hasStopped` reject. `hasStopped` never writes (spy on `store.write`)
  - `kit/test/stop-delete.test.ts` and `kit/test/subscription.test.ts` pass unchanged
  - _Requirements: blackout-line 6.7, 6.11; design K1_
- [x] 1.3 K2: add an optional `errorCopy`
  - In `kit/src/errors.ts` export `ErrorCopy` with optional `generic`, `invalidInput`, `unavailable` and `rateLimited`. Add an optional second argument to `toUserMessage(err, errorCopy?)`. A supplied text passes the same `assertSafeUserMessage` checks (GSM-7, at most `LIMITS.reply.errorMaxLength`, a recovery action word, no internal detail) or the call throws at construction time. Defaults are the current texts
  - In `kit/src/agent/tool-registry.ts` add an optional constructor argument `{ errorCopy?: { unknownTool?: string; invalidInput?: string; toolFailed?: string } }` with the same validation. `new ToolRegistry()` behaves as today
  - In `kit/src/processor.ts` add `errorCopy?: ErrorCopy` to `MessageProcessorConfig`, validate it in the constructor like `copy`, and pass it to `toUserMessage` in `failure()` and for the rate-limit reply
  - Export the `ErrorCopy` type from `kit/src/index.ts`. Do not change any default text
  - _Requirements: blackout-line 10.8; design K2_
- [x] 1.4 Write the required test `kit/test/error-copy.test.ts`
  - Without `errorCopy`, every error text is byte-for-byte what it is today (compare with the constants exported through `toUserMessage` and `ToolRegistry.invoke`)
  - With `errorCopy`, a store failure, a rate-limited number, an unknown tool, a tool that throws, and invalid tool input each reply with the supplied text on SMS
  - A supplied text that is not GSM-7, is over `LIMITS.reply.errorMaxLength`, has no recovery word, or looks like a stack trace makes the constructor throw
  - _Requirements: blackout-line 10.8; design K2_
- [x] 1.5 Checkpoint: kit amendments
  - Run `pnpm test` and `pnpm typecheck`. All existing kit, Oja Ghost and phantom-handset tests pass unchanged
  - Append a short "Amendment 2026-11-21 (blackout-line)" note to `.kiro/specs/kit-core/design.md` for `hasStopped`, the durable STOP, and `errorCopy`, and point to this spec

### 2. App scaffold, config and the User-Agent test

- [x] 2.1 Scaffold the package
  - In `apps/blackout-line/package.json` add `zod` to `dependencies` with the same range as `kit` (`^4.6.7`), and add `"exports": { ".": "./src/index.ts" }` as in `apps/oja-ghost/package.json`. Run `pnpm install` and confirm no other package changes
  - Create the empty files listed in design.md "File layout", each with a one-line comment saying what it will hold. Keep `src/index.ts` as it is until task 11. Keep `test/smoke.test.ts`
  - _Requirements: blackout-line 1.1, 1.8_
- [x] 2.2 Write `app.config.ts`, `copy.ts`, `keys.ts` and `window.ts`
  - `blackoutConfig`: id, name, `*385#`, `38500`, `MENU`, `ALERTS`; the User-Agent `BlackoutLine/1.0 (GhostLineKit open source)`; the three source lines (live, demo, simulation), the Official_Line, `NWS gave no instruction.`, and `generic` safety lines per severity; `limits` (family 5, invitations 5 per day per Person, 2 per day per recipient, 7-day expiry and no-repeat, 3 `OK` and 6 `HELP` per hour, dedupe 30 s, 3 send tries, reverse-index cap 20, cache 2 min, stale 15 min, fetch timeout 8000 ms, 10 alerts, page 3, shelter distance 50 miles, Simulation 60 min, minimum action 40 characters); `words` (`ok`, `help`, `alerts`, `shelter`, `next`, `family`, `simulate`, `yes`, `no`); `intentNames` and `intentTool`; the emergency number `911` and the `211` hint; the simulation point
  - `copy`: one flat `Messages` object typed by an interface, so a missing key is a compile error. English only. All GSM-7, no emoji, no joke, no Halloween wording. `processorCopy` (every field says `MENU`, not `HELP`, at most 160 characters) and `nextStep` (`Send MENU for options`) and `errorCopy` (K2, texts that say `MENU`)
  - `fill(template, values)` in `copy.ts`. `keys.ts` has the key builders and record types from the design data model. `window.ts` has `slide(times, now, windowMs, max)`
  - Leave the demo ZIP table and the shelter list empty. Tasks 4.1 and 4.2 fill them
  - _Requirements: blackout-line 1.6, 1.7, 4.1, 4.2, 10.8, 10.9, 10.12_
- [x] 2.3 Write `checkConfig()` and the required User-Agent test (P3)
  - `checkConfig()` runs inside `createBlackoutLine` and throws when: a template or static string is not GSM-7 or is too long, `processorCopy` or `errorCopy` or `nextStep` is over its limit, any text names `HELP` as a way to get options, a source line or the Official_Line is missing, or any channel budget is below `minBudget` (design "summary.ts")
  - Required test `apps/blackout-line/test/user-agent.test.ts`: the configured User-Agent matches `^[A-Za-z]+/\d+(\.\d+)* \([A-Za-z ]+\)$`, contains no `@`, contains no run of 7 or more digits, and contains no `http`
  - Example test in the same file: `checkConfig()` passes on the real config and throws on a copy with a `HELP` option text, a curly quote, or a User-Agent with an email
  - _Requirements: blackout-line 4.1, 4.2, 4.3, 11.3, 10.8_

### 3. Text, ZIP and phone

- [x] 3.1 Implement `text.ts`, `zip.ts` and `phone.ts`
  - `toGsm7`, `collapse`, `cutAtWord` as in design.md "text.ts": whitelist output, no URLs, idempotent, never throws. `parseZip`. `normalisePhone`, `lastFour`, `validLabel`
  - _Requirements: blackout-line 2.4, 2.1, 6.1, 6.10, 9.6_
- [ ]* 3.2 Write property tests in `apps/blackout-line/test/text.pbt.test.ts` and `phone.pbt.test.ts`
  - `toGsm7(s)` is GSM-7 for any string (use the generators from task 4.3 or a local pool of newlines, emoji, right-to-left marks, `[ ] { } \ ^ ~ |`, curly quotes, accents), is idempotent, and contains no `http`
  - `normalisePhone` is idempotent, its output matches `^\+\d{8,15}$` when defined, and several written forms of one number give one result
  - _Requirements: blackout-line 11.4_

### 4. Demo data

- [x] 4.1 Fill the demo ZIP table with verified entries only (owner chose option 2: `apps/blackout-line/data/demo-zips.csv`, 33 ZIPs)
  - Done from the owner's file only (`data/demo-zips.csv`, the US Census 2024 Gazetteer ZCTA). The rows are embedded in `app.config.ts`, which never reads the CSV at runtime. The `state` column is not from the Census file, and the code comments say so
  - Fill `blackoutConfig.demoZips` with `{ lat, lon, state, source }` entries, points rounded to 2 decimals, each checked against the named public source (the Census ZCTA gazetteer, with the file name and year in `source`). Include the two demo-feed ZIPs and the three shelter-area ZIPs. Add other ZIPs only if they are verified. An entry that cannot be verified is left out
  - Implement the default `locateZip` as a lookup in the table. Label the table in code as demo coverage, not full US coverage
  - Example test `apps/blackout-line/test/zip-table.test.ts`: every key is a 5-digit ZIP, every latitude is in 17 to 72, every longitude is in -180 to -65, every `source` is non-empty, and the demo-feed and shelter-area ZIPs are present
  - _Requirements: blackout-line 2.16, 3.2, 5.1; design "Demo ZIP table"_
- [x] 4.2 Write the demo shelter list and `geo.ts`
  - 9 fictional Shelters in 3 areas, from `Demo Shelter AAA-1` style names and `100 Example St` style addresses, each with an id, a capacity note and a point computed as a small fixed offset (a few miles) from a verified area ZIP point of task 4.1. Nothing may match a real place. The default `shelters` source carries the label `DEMO shelter list, not real. Do not travel to it.`
  - `distanceMiles` and `nearestShelter` as in design.md "geo.ts" (ties to the lower id, empty list gives `undefined`)
  - Depends on task 4.1 for the anchor points. `geo.ts` itself can be written first and tested with fictional points
  - _Requirements: blackout-line 5.1, 5.3, 5.4, 5.7, 5.8_
- [ ]* 4.3 Write the optional property test in `apps/blackout-line/test/geo.pbt.test.ts`
  - `nearestShelter` returns a Shelter whose distance is at most every other Shelter's, and ties go to the lower id
  - _Requirements: blackout-line 11.4_

### 5. NWS parsing and alert summaries (P1)

- [x] 5.1 Implement `nws.ts`
  - The zod schemas, `parseAlerts`, `activeAlerts` and `formatUntil` as in design.md. Unknown fields are ignored. A failing feature is counted. `shapeOk` is `false` for a missing `features` array or when every feature fails. `Test`, `Exercise`, `Draft` and `Cancel` are removed. An alert with no `expires` and no `ends` is kept. Sort by severity, then earliest end, then id
  - _Requirements: blackout-line 2.2, 2.13_
- [x] 5.2 Implement `summary.ts`
  - `actionText`, `cutAction`, `summariseAlert`, `minBudget`, `planPage` and `renderAlerts` exactly as in design.md "summary.ts". `summariseAlert` reads every field through a `typeof` check and never throws. The tail (source and Official_Line) is always present. Context is dropped from the end first. USSD shows only the top alert and drops the hint when it would push the budget below `minBudget`
  - _Requirements: blackout-line 2.3, 2.5, 2.6, 2.7, 2.8, 2.9, 10.5_
- [x] 5.3 Write the generators in `apps/blackout-line/test/gen.ts`
  - `genText`, `genAlert`, `genCtx`, `genBudget`, `genPhone` and `genFamily` as in design.md "Generators". Alert text includes newlines, tabs, URLs, curly quotes, accents, emoji, right-to-left marks, null characters and the empty string. `instruction` is missing or `null` in about a third of cases. Phone numbers appear in several written forms
  - _Requirements: blackout-line 11.5_
- [x] 5.4 Write the required PBT P1 in `apps/blackout-line/test/summary.pbt.test.ts`
  - **P1:** for `genAlert`, `genCtx` and `genBudget` (never below `minBudget(ctx)`, with `minBudget` itself over-weighted), `s = summariseAlert(a, ctx, budget)` satisfies: `s.length <= budget`; `detectEncoding(s) === 'GSM-7'`; `s` contains `ctx.sourceLine` and `ctx.officialLine`; with `act = actionText(a, ctx)` never empty, `s.startsWith(act)` when `act` fits, else `s.startsWith(act.slice(0, 40))` and the action ends in `...`; when the cleaned instruction fits, `s` contains it in full
  - **Also:** `renderAlerts` with 1 to 6 generated alerts returns text within the reply budget (418, less the marker reserve in Simulation), at most 3 segments through `splitMessage`, every shown summary satisfies the checks above, and the trailer states the number not shown
  - Keep any counterexample as a named regression example with a comment saying what bug it found
  - _Requirements: blackout-line 11.1, 11.5, 11.6, 2.5, 2.6, 2.7_

### 6. Family, check-in planner, commands, marker (P2, pure half)

- [x] 6.1 Implement `family.ts`
  - `addMember`, `removeNth`, `confirmPhone`, `declinePhone`, `expire` with the rules in design.md. No function mutates its input. A failure returns no list. Declined, pending and confirmed members count toward the limit of 5
  - _Requirements: blackout-line 6.1, 6.2, 6.3, 6.5, 6.6, 6.10, 6.14_
- [x] 6.2 Implement `checkin.ts`
  - `planCheckIn(owner, members, subscribed)`, `checkInText` and `invitationText`. The planner normalises every number, keeps only confirmed, valid, subscribed, non-owner members, removes duplicates, and keeps list order. Texts come from config templates, are GSM-7 and at most 2 segments with 20-character labels. The Invitation says `Reply NO or STOP to block` (K1)
  - _Requirements: blackout-line 7.2, 7.6, 6.4, 6.9_
- [x] 6.3 Write the required PBT P2, pure half, in `apps/blackout-line/test/checkin.pbt.test.ts`
  - **P2 (planner):** for `genFamily` and a generated subscribed set, `planCheckIn` returns each eligible number exactly once in list order and nothing else: no pending, declined or removed member, no unsubscribed number, no duplicate, no different written form of a number already listed, and not the owner. The result is deterministic
  - Task 8.3 extends this file with the runner half of P2. Both halves together are the required P2
  - Keep any counterexample as a named regression example
  - _Requirements: blackout-line 11.2, 7.2_
- [x] 6.4 Implement `commands.ts`, `provider.ts`, `marker.ts` and `feeds.ts`
  - `routeIntent` and `parseFamily` as in design.md. A ZIP always routes to `alerts`. `OK` and `HELP` match the whole message only, so `ok thanks` is `freetext`. `routeIntent` never returns `unrecognized`
  - `BlackoutRuleProvider implements LlmProvider`: `classifyIntent` returns `{ name: routeIntent(message), parameters: {}, rawMessage: message }`. `complete` returns a short fixed string
  - `withMarker` and `markerReserve` as in design.md "marker.ts". `feeds.ts`: `demoFeed(zip, now)` (two fictional alerts for one demo ZIP, one with `instruction: null`; none for the other) and `stormFeed(now)`, both NWS-shaped, built from the clock so `expires` is later than `now`. The demo ZIPs come from `blackoutConfig` (task 4.1 sets them)
  - _Requirements: blackout-line 3.1, 3.2, 3.3, 8.2, 8.3, 8.5, 8.7, 10.11_
- [ ]* 6.5 Write example tests for the router, the fixtures and the family list
  - `apps/blackout-line/test/commands.test.ts`: a table of about 30 messages with the expected intent, including `77002`, `alerts 77002`, `ok`, `OK.`, `ok thanks` (`freetext`), `HELP`, `I need help`, `family add 202 555 0123 Mom`, `YES`, `no`, `0`, `00`, `3`, and that every result is in `intentNames`
  - `feeds.test.ts`: `parseAlerts(demoFeed(...))` and `parseAlerts(stormFeed(...))` return `shapeOk: true`, no skipped features, and alerts that `activeAlerts` keeps (Requirement 3.6)
  - `family.pbt.test.ts`: list operations keep the size at most 5, no duplicate number and no owner
  - _Requirements: blackout-line 3.6, 11.4, 11.9_

### 7. Alert sources

- [x] 7.1 Implement `sources.ts`
  - `getAlerts(zip, ctx)` in the order of design.md "Alerts": Simulation (storm feed, no lookup, no cache, no network), Demo_Mode (`locateZip`, then `demoFeed`, never `fetchAlerts`), then live (`locateZip`, fresh cache, `fetchAlerts` with `{ userAgent, timeoutMs }` and a point rounded to 2 decimals, `parseAlerts`, cache write, stale fallback at most 15 minutes with `ageMs`, else `unavailable`). A rejected call and `shapeOk: false` are both failures. It sends the endpoint only the point
  - _Requirements: blackout-line 2.1, 2.10 to 2.14, 3.1, 4.2, 4.4, 4.5, 8.2_
- [x] 7.2 Implement the `alerts`, `alerts_next` and `shelter` handlers
  - Reply templates from design.md "Alerts" and "Shelter": alerts, none (with time and "not a guarantee"), `unknown_zip` (never "no alerts"), `unavailable` (never "no alerts"). All end with the Official_Line. Save `bl:zip`. `NEXT` shows the next page and advances the offset
  - Shelter: ZIP from the message or `bl:zip` or ask. Action first, the label, the Official_Line, `211` hint. Over 50 miles gives the no-shelter-near reply. No wording says a shelter is open
  - _Requirements: blackout-line 2.9, 2.10, 2.11, 2.12, 2.14, 2.15, 5.2, 5.3, 5.5, 5.6, 5.7_
- [x] 7.3 Write the required sources test `apps/blackout-line/test/sources.test.ts`
  - A fake `fetchAlerts` that records calls and a `TestClock`. Demo_Mode and Simulation never call it. Live mode calls it once per ZIP within the cache window. A rejection, `{}`, and a response where every feature is invalid each give `unavailable` (or a cached result with its age when one is at most 15 minutes old, and nothing older). A fetch that returns no features gives `none`. The `userAgent` passed equals the configured string, and the point has at most 2 decimals. Done: 27 tests. The whole app is also driven in Demo_Mode and in Simulation with a fetch function that throws if it is called, and `demo` defaults to true only when no `fetchAlerts` is given
  - _Requirements: blackout-line 11.8, 2.12, 2.13, 2.14, 3.5, 4.4, 4.5_

### 8. Invitations and check-ins (P2, runner half)

- [x] 8.1 Implement `invite.ts`
  - `inviteMember` in the 7 steps of design.md: blocked or `hasStopped` numbers get a generic refusal that does not say why; per-Person and per-recipient counters with `slide`; `addMember`; kit `RateLimiter` outbound check; write list, then reverse index, then send the Invitation; roll back on a failed send; counters written only on success
  - `answerInvitation` for `YES` (confirm on every live Invitation, notify each owner once, ignore a failed notification) and `NO` (global block, decline everywhere, no message to owners)
  - _Requirements: blackout-line 6.1 to 6.13_
- [x] 8.2 Implement `send.ts`
  - `runCheckIn` in the 6 steps of design.md: `isSubscribed` for each confirmed member, `planCheckIn`, the 30-second repeat rule on `bl:ci`, the per-Person hourly cap (3 `OK`, 6 `HELP`) with `slide`, the record written before any send, the per-recipient kit outbound check, up to 3 tries, `sent` written after each success, and the reply with counts and the Official_Line. `HELP` replies start with `If you are in danger call 911.`. Logs hold the check-in id, counts and masked numbers only
  - `previewCheckIn` for Simulation: labels only, nothing sent, no `bl:ci` or `bl:cnt` write
  - _Requirements: blackout-line 7.1 to 7.14_
- [x] 8.3 Write the required PBT P2, runner half, in `apps/blackout-line/test/checkin.pbt.test.ts`
  - **P2 (runner):** `MemoryStore`, `TestClock`, a recording fake `ChannelAdapter` with a scripted number of failures per recipient (0 to 2), kit `user:` records written for the subscribed numbers. Run `runCheckIn` for `genFamily` 1 to 3 times inside the 30-second window. For every number in the planner's result, the count of successful sends is exactly 1. For every other number (pending, declined, removed, unsubscribed, the owner, another written form of a number already sent to), it is 0. A recipient that always fails ends `failed` with no successful send
  - **Also:** a `HELP` and an `OK` within 30 seconds are two Check_Ins. A second `OK` after the window is a new Check_In and counts toward the hourly cap, and the fourth `OK` in an hour sends nothing and says why. A `HELP` over the recipient limit still starts with the 911 line
  - Keep any counterexample as a named regression example
  - _Requirements: blackout-line 11.2, 7.3, 7.4, 7.10_
- [x] 8.4 Write the required example tests for invitations in `apps/blackout-line/test/invite.test.ts`
  - Add, YES, then a check-in reaches the member. A pending member gets nothing. NO blocks the number for another Person. A sixth member is refused. Six Invitations in a day from one Person: the sixth is refused. Three Invitations to one number from three Persons in a day: the third is refused. An expired Invitation turns into `declined` and cannot be repeated for 7 days. A stopped number (`hasStopped`) is never invited. A failed Invitation send rolls the member back. Done: 23 tests. They also check the Invitation wording and its limits (requirements 6.4 and 6.9), that YES confirms for every Person with a live Invitation and tells each of them, that NO blocks the number for everyone and the refusal does not say why, that `FAMILY LIST` never shows a full number, and that a removed member gets no later check-in
  - _Requirements: blackout-line 6.2 to 6.12_

### 9. Tools, flows and Simulation

- [x] 9.1 Implement `tools.ts` with `defineTool`
  - The shared `Input` zod schema (the `text` field truncates and never fails). `defineTool` runs, in order: first-use record, Simulation record (an expired one is deleted), the handler inside `try/catch` (an error is logged by code only and replaced with the config `errorReply`), then `withMarker`. Tools: `menu`, `alerts`, `alerts_next`, `shelter`, `checkin`, `family`, `simulate`, `consent`, `step`
  - `family` handles `FAMILY`, `LIST`, `ADD`, `REMOVE`, `NAME`. `FAMILY ADD` in Simulation replies that it is not available and sends nothing. `checkin` calls `previewCheckIn` in Simulation. `menu` on SMS and web lists the commands, says the line does not replace emergency services, says to call 911, and ends with the Official_Line
  - _Requirements: blackout-line 1.3, 1.4, 6, 7, 8.4, 8.7, 9.8, 9.9, 10.10_
- [x] 9.2 Implement `flows.ts` and the `step` tool
  - The flow record, expiry and the `0` and `00` rules from design.md "Flows". Root menu with the emergency line, `alerts`, `shelter`, `ok` and `help` (with `1 Send  2 Cancel` on USSD only), and `family` flows. Screens are built with `renderMenuScreens` and fit 140 characters. With Simulation on, `0` at the root exits Simulation
  - `step` order: back or menu, active flow input, digit starts a flow, else the `unrecognized` reply with 3 examples (`77002`, `SHELTER`, `OK`). A timed-out flow starts from the menu and never sends a check-in or an Invitation
  - _Requirements: blackout-line 10.2 to 10.7, 10.11, 7.11, 8.3_
- [x] 9.3 Implement the `simulate` tool
  - `SIMULATE` turns it on for 60 minutes, `SIMULATE OFF` and `EXIT` turn it off (the ending reply says `Simulation ended. These were not real alerts.` and carries no marker). A record past its time is deleted on the next message
  - _Requirements: blackout-line 8.1, 8.6, 8.8_
- [x] 9.4 Write the required Simulation marker test (P4) in `apps/blackout-line/test/simulation.test.ts`
  - Build the app with a fake `fetchAlerts` that records calls, a recording `sms` fake and `demo: false`. Turn Simulation on, then drive each intent (`menu`, `alerts`, `next`, `shelter`, `checkin_ok`, `checkin_help`, `family`, `simulate`, `yes`, `no`, `choice`, `freetext`) on SMS and on USSD, plus a forced tool error. Assert `SIMULATION ONLY` in every reply, every USSD screen at most 140 characters, and every SMS reply GSM-7
  - Assert the fake `fetchAlerts` was never called and the `sms` fake never received a message. Then `SIMULATE OFF`: the reply says `Simulation ended` and later replies carry no marker. A record older than 60 minutes (move the `TestClock`) ends Simulation
  - _Requirements: blackout-line 11.3, 8.2 to 8.8, 11.8_
- [ ]* 9.5 Write the reply-length test `apps/blackout-line/test/limits.test.ts`
  - For every tool on SMS: at most 3 segments through `formatReply`. For every USSD screen: at most 140 characters. For `ALERTS` with the live, demo and simulation source lines: the summary keeps action, source and Official_Line
  - _Requirements: blackout-line 10.3, 10.6, 10.7, 11.4_

### 10. `eraseUserData`

- [x] 10.1 Implement `erase.ts`
  - `eraseUserData(phone)` as in design.md "Privacy": as a Person, delete the family list and the Person's other `bl:` keys and remove the Person from each member's reverse index; as a member, use `bl:rev` to remove the number from every list, every `invited` entry and the open check-in record, then delete `bl:rev`, `bl:block` and `bl:rcpt`. Every step tolerates a missing record, so a second call changes nothing
  - _Requirements: blackout-line 9.3, 9.4, 6.13_
- [x] 10.2 Write the required DELETE sweep test `apps/blackout-line/test/erase.test.ts`
  - Build a Person with a list of three members (one confirmed, one pending, one declined), a saved ZIP, a Simulation flag, a flow, a check-in record and counters. Erase the Person: no `bl:` key and no stored value holds the Person's number, other people's lists are unchanged, and a member's NO block record stays (it belongs to that member, and erasing the Person who invited them must not unblock them for everyone else; the first wording of this task said no key naming a member's number may remain, which was wrong). Erase a confirmed member: the number is gone from the owner's list, `invited` and the check-in record, the block record is gone, and the owner's other members are unchanged. A second call changes nothing, and erasing a number with nothing stored writes nothing. Done: 9 tests, including a number that is both a Person and a member, and a number that said NO (its block goes too, so it can be invited again)
  - _Requirements: blackout-line 9.3, 9.4, 6.13_

### 11. `createBlackoutLine` and the package entry

- [x] 11.1 Implement `index.ts`
  - `createBlackoutLine(deps?)` returning `BlackoutLineApp`: `id`, `name`, `tools`, `intentNames`, `copy` (from `processorCopy`), `buildToolCall` from the intent to tool table, `eraseUserData`, `llm` (`BlackoutRuleProvider`), `nextStep` and `errorCopy` (K2). Defaults: `MemoryStore`, `SystemClock`, `RateLimiter` from the store and clock, `createLogger()`, the default `locateZip` and shelters, and `demo` is `true` only when no `fetchAlerts` is given. Run `checkConfig()` at creation
  - Export `createBlackoutLine` and the types (`BlackoutLineApp`, `BlackoutLineDeps`, `FetchAlerts`, `LocateZip`, `ShelterSource`, `Shelter`). Export nothing else from the app internals
  - _Requirements: blackout-line 1.2 to 1.9_
- [ ]* 11.2 Write the shape and import tests
  - `apps/blackout-line/test/shape.test.ts`: the object has every `HandsetApp` field with the right types, and the intent to tool table covers every intent. An import scan of `apps/blackout-line/src` fails on any import other than `@ghostline/kit`, `zod` and relative paths
  - One scripted walkthrough with fakes: `ALERTS`, a demo ZIP, `NEXT`, `SHELTER`, `FAMILY ADD`, the member's `YES` from a second number, `OK`, then `SIMULATE`, a ZIP, `OK`
  - _Requirements: blackout-line 1.1, 1.3, 11.9_

### 12. Checkpoint

- [x] 12.1 Checkpoint: app
  - Needs task 4.1 done. Run `pnpm test`, `pnpm test:pbt` and `pnpm typecheck`. The required tests pass: P1, P2 (both halves), P3 (User-Agent), P4 (Simulation marker), and the K1 and K2 kit tests
  - Confirm by search that no file in `apps/blackout-line` imports `kit/src` or reads `process.env`, and that no test calls a real network
  - Report any counterexample the property tests found, with the regression example that records it

### 13. phantom-handset: swap the stand-in

This group is separate so the app can be reviewed before the handset changes. It adds a workspace dependency on the app's own package (no external package), as was done for Oja Ghost.

- [x] 13.1 Add the optional `errorCopy` field (K2)
  - In `phantom-handset/server/apps.ts` add `errorCopy?: ErrorCopy` to `HandsetApp`. In `phantom-handset/server/wire.ts` pass it to `new ToolRegistry({ errorCopy: ... })` (the registry part) and to `MessageProcessor` (the processor part), only when the app sets it. The stand-in and Oja Ghost apps do not set it, so nothing changes for them
  - Run the existing phantom-handset tests. They pass unchanged
  - _Requirements: blackout-line 10.8; design K2_
- [x] 13.2 Swap the stand-in for the real app
  - Add `@ghostline/blackout-line` as a workspace dependency of `phantom-handset`. Change `getApps()` to return `[createOjaGhost({ store, clock }), createBlackoutLine({ store, clock, sms })]`, where `sms` is a small recording `ChannelAdapter` in `phantom-handset/server` that keeps messages in memory and sends nothing. No `fetchAlerts` is passed, so the app runs in Demo_Mode and every alert reply says `DEMO`. Remove the Blackout Line stand-in from the list
  - Update the two "placeholder, confirm with the app specs" comments in `handset-config.ts` for `*385#` and `38500`. Do not change the values
  - Showing messages sent to family numbers in the handset, and replying `YES` from a second demo number, are out of scope (decision D6c). The recording adapter only makes them testable
  - _Requirements: blackout-line 1.3, 1.5, 3.1, 3.4; decision D6b_
- [x] 13.3 Add the compile-time check and a handler walkthrough
  - In `phantom-handset/test`, assert at compile time that `createBlackoutLine()` is assignable to `HandsetApp`
  - A handler test with the real wiring: dial `*385#` with `MENU` (the root screen is at most 140 characters and names `1 Alerts`), SMS a demo ZIP (the reply starts with the action, contains `DEMO` and the Official_Line), `SHELTER` (contains `DEMO shelter list`), `SIMULATE` then `OK` (every reply starts with `SIMULATION ONLY` and the recording adapter has no messages)
  - _Requirements: blackout-line 1.3, 3.4, 8.3, 10.2_
- [x] 13.4 Compare the scripted replay fixture
  - Read `phantom-handset/src/fixtures/blackout-line-demo.json` and compare it with the live replies. Do not edit it. If it shows text the live app no longer sends (for example an alert that is not marked as demo), list the differences in your report and let the owner decide, because the fixture is the scripted video material
  - _Requirements: blackout-line 3.4_
  - **Record (2026-11-29).** The old scripted fixture was compared with the live app's replies for the same inputs (a USSD session, then SMS). It differed in these ways:
    1. The root menu had 3 options (`Alerts`, `Shelters`, `I'm OK`) and no emergency line. The live menu has an emergency title and 5 options, including `4 I need help` and `5 Family`.
    2. The alert was shown at once, with `Source: US National Weather Service` and no DEMO label. The live app asks for a ZIP first, and its source line is `Source: DEMO data, not live NWS.` (requirement 3.4).
    3. The shelter was "Central High School, 12 Main St. Open now. Source: city emergency office." The live app gives a fictional `Demo Shelter HOU-1` with `DEMO shelter list, not real.` and never says a shelter is open (requirement 5.7).
    4. USSD `3` sent an I'm OK to "2 family contacts" at once. The live app asks `1 Send  2 Cancel` when there is someone to send to, and says nobody was sent when no family has said YES.
    5. `START` replied "Welcome back. Send HELP for options." In the live app `HELP` sends a family alarm, so the live reply says `Send MENU for options`.
    6. The SMS replies carried chaining text ("Reply SHELTER for the nearest one") that the live app does not send.
  - **Decision (owner):** re-record the fixture from the real live replies, keep it deterministic, label it DEMO, and add a test that fails if it drifts.
  - **Done:** `phantom-handset/test/support/record-blackout.ts` records the scripted conversation through the real handler (fixed clock, built-in fake number, empty store, recording SMS adapter). `pnpm fixtures:record` rewrites `phantom-handset/src/fixtures/blackout-line-demo.json`. `phantom-handset/test/fixtures-drift.test.ts` fails if the committed file differs from a fresh recording, and checks that the fixture is labelled DEMO, never claims a live source or an open shelter, never says "HELP for options", is GSM-7, and keeps USSD screens within 140 characters. Trace times are not recorded (the clock is frozen): `at` is the event's position and `durationMs` is dropped. The old Oja Ghost fixture was not re-recorded.

### 14. Optional tasks

- [ ]* 14.1 Write the remaining optional property tests
  - Every template of `blackoutConfig.copy` filled with generated values is GSM-7 and fits its channel. `slide` never allows more than `max` in a window. The family operations and the shelter property are in tasks 6.5 and 4.3
  - _Requirements: blackout-line 11.4_
- [ ]* 14.2 Add a second shelter provider test
  - An injected `shelters` source with a different label replaces the demo label in the reply, and the tools need no change
  - _Requirements: blackout-line 5.8_

### 15. README notes and final checks

- [x] 15.1 Final checks and notes
  - Run `pnpm test`, `pnpm test:pbt` and `pnpm typecheck`
  - Add a short Blackout Line section to the root `README.md`: the codes `*385#` and `38500`, the commands (ZIP, `ALERTS`, `NEXT`, `SHELTER`, `OK`, `HELP`, `FAMILY`, `SIMULATE`, `MENU`), "not a replacement for emergency services", "demo data, not live alerts" in demo mode, the demo ZIP coverage limit, the family consent rules (opt-in by `YES`, `NO` blocks, caps), the at-least-once limit for check-ins (a crash between a send and its record can repeat one message to one member), and that Simulation is marked in every reply. Do not claim a line count
  - Do not edit `docs/kiro-log.md`. It only takes entries the owner dictates
  - Report which decisions are still open: D6a (a production `fetchAlerts`), D6c (showing family messages in the handset), D6d (a real shelter dataset), and the full ZIP table

## Question for the owner (answered: option 2)

The demo ZIP table must hold only coordinates that can be verified, and I cannot verify any from memory. The public-domain source is the US Census ZIP Code Tabulation Area (ZCTA) gazetteer, a zip file of a few megabytes from `www2.census.gov`. Please choose one:

1. **I may download it** (one HTTPS request to `www2.census.gov`), read only the rows for the ZIPs we need, and record the file name and year in each entry's `source`. The file is not committed.
2. **You supply the file** (or the ZIPs with their latitude and longitude) and I use only that.
3. **Skip the table for now.** `locateZip` has no default entries, Demo_Mode answers every ZIP with the not-covered reply, and the app is tested with fictional points. The demo then cannot show an alert without an injected `locateZip`.

I also need the ZIPs to cover: two for the demo feed (one with alerts, one without) and three shelter areas. I propose Houston, Miami and New Orleans, but any three metro areas will do.
