# Design Document
## Overview
All changes are in `phantom-handset` (browser, server) and `apps/oja-ghost`. `kit` is not edited. The browser stays a pure HTTP client. No dependency is added.
Findings from reading the code that shape the design:
- **Rate limit.** In `kit/src/processor.ts`, an over-limit inbound message does produce the kit's own text ("Too many messages. Wait 1 min and try again."). But `finish()` then runs that reply through the **outbound** limiter (10 per 60 s, `LIMITS.rateLimit`), which is already full, so the reply is dropped and `messages` is `[]`. The inbound refusal emits a trace event only when trace is on; the outbound drop emits none. The kit logs `RATE_LIMITED` and `OUTBOUND_LIMITED` through the `SafeLogger` that `server/wire.ts` already passes in. So the handset can detect it with no kit change.
- **Demo book.** `seedDemo()` seeds shared prices once (key `oja:seed`) and the Sample_Book only for `ojaConfig.demo.phone`. `ensureSeeded()` takes no phone, so it cannot seed per number.
- **Statistic.** `handset-config.ts` holds the sentence and the label "ITU 2023" with no link. The ITU page confirms 63 and 37 (see requirements, Introduction).
### Architecture of the new pieces
```mermaid
flowchart LR
  subgraph Browser["phantom-handset/src (no kit runtime import)"]
    SW["AppSwitcher"] --> ST["reducer: selectApp"]
    CH["ChipRow"] --> ST2["reducer: quickSend / quickDial"]
    ST2 --> SP["same Send_Path as Write screen"]
    HD["HeroDemo (own state, ScriptedTransport)"]
    TP["TracePanel + traceLabel()"]
    SS["StatsStrip"] --> BS[("generated/build-stats.json")]
  end
  subgraph Server["phantom-handset/server"]
    H["handler.ts"] --> LG["limit-watch logger wrapper"]
    LG --> K["kit SafeLogger"]
  end
  subgraph App["apps/oja-ghost"]
    SD["seed.ts: seedPrices() + seedBook(phone)"]
    ER["erase.ts: also deletes seed marker"]
  end
  SP -- "POST /api/web/:appId" --> H
  H -- "{messages, trace, rateLimited?}" --> SP
```
### File layout (new or changed)
```
phantom-handset/
  scripts/write-stats.mjs            # new: reads repo files, calls countStats(), writes JSON
  src/stats/countStats.ts            # new: pure counting over file contents
  src/generated/build-stats.json     # generated, gitignored (folder only, never .kiro)
  src/chips/chips.ts                 # new: pure chipsFor(profile), validateChip()
  src/ui/ChipRow.tsx  AppSwitcher.tsx  # new
  src/landing/HeroDemo.tsx  StatsStrip.tsx  # new
  src/trace/traceLabel.ts            # new: pure plainLabel(event)
  src/trace/TracePanel.tsx           # changed: title, labels, details
  src/state/reducer.ts               # changed: quickSend, quickDial, rateLimited notice
  src/transport/guards.ts            # changed: optional rateLimited
  src/config/handset-config.ts       # changed: chips, tabs, hero, strip, notice copy, sourceUrl
  shared/api.ts                      # changed: SendResponse.rateLimited?
  server/handler.ts  server/wire.ts  server/limit-watch.ts   # changed / new
apps/oja-ghost/src/seed.ts keys.ts erase.ts tools.ts index.ts # changed
```
## Components and Interfaces
### 1. Quick-start chips (Req 1)
```ts
export interface Chip { id: string; kind: 'text' | 'dial'; label: string; value: string }
export function chipsFor(profile: AppProfile): readonly Chip[];     // from Handset_Config
export function validateChip(chip: Chip, limits: Limits): string[]; // empty = valid
```
- Chips live in `AppProfile.chips` in Handset_Config. The dial chip's `value` is the profile's own `ussdCode`, so it cannot drift from the app profile.
- `validateChip` checks GSM-7 and a single segment with `smsCounter` and the server limits. A test runs it on every chip of every profile.
- Reducer actions: `quickSend { text }` and `quickDial { code }`. Each first sets `screen` to `write` (or `dial`) with the text in the buffer, then returns the same `Plan` that Send or Call returns today. The hook runs the plan with `executePlan`, exactly as for the keypad. No second send function exists.
- In flight (`state.pending`), the chip row is `aria-disabled` and its handler returns early.
- In scripted mode, `chipsFor` marks a chip disabled when its value is not an input of the loaded Fixture. The visible reason comes from Handset_Config.
- Placement: under the phone on narrow screens, beside it from the 900 px breakpoint. The row wraps. Chip height is at least 44 px (WCAG 2.5.8 target size).
### 2. App switcher (Req 2)
`AppSwitcher` renders `role="tablist"` with one `role="tab"` per `handsetConfig.apps`, roving `tabindex`, arrow/Home/End keys. It dispatches the existing `selectApp` action (used by Home, Apps). It owns no state of its own. The Chip_Row reads the Selected_App from the same state. A tab panel is not used (the phone is not a panel of content), so tabs carry `aria-controls` to the phone region id.
### 3. Hero demo (Req 3)
- `HeroDemo` uses a separate `useAutoplay` + `ScriptedTransport` instance and renders the existing `Lcd` component read-only. It never touches the live phone state.
- Start: on mount when `useReducedMotion()` is false. Otherwise it renders the last frame and a Play button.
- Plays once, then stops on the last frame. Pause/Play is a real button. Sound is off by default and there is no sound control in the hero (the existing `beep.ts` is not called there).
- A visually hidden `<section aria-label="Demo conversation">` holds the transcript as a list. The animated LCD is `aria-hidden`, and the Announcer is not used.
- "Try it yourself": stops the demo, calls `phoneRef.focus()`, and `scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })`.
- The hero reserves the LCD box with fixed `aspect-ratio`, so there is no layout shift.
- Fixture load failure: render nothing for the demo. The hero text and button stay.
### 4. Plain-label trace (Req 4)
`plainLabel(event: HandsetTraceEvent): string` is pure and total. Rules, in order:
1. `tool_call` with a known tool name: "Running: " + label from `handsetConfig.copy.trace.tools[tool]` (for example `price` gives "Looking up a price").
2. `tool_result`: "Got the answer" (`ok`) or "That step failed" (not `ok`).
3. `reasoning`: the event `title` already written by the kit in plain words (for example `Understood as "price"`), mapped through `trace.reasoning` patterns when one matches.
4. Fallback: the title, or "Working on it", cut to 80 characters.
The label is built only from fields that the server already redacted and masked, and never from `summary`. The raw title and summary stay in a `<details>` on each step.
### 5. Stats strip (Req 5)
`countStats(files)` is pure: input `{ specs: { name, requirements: string, design: string, tasks: string }[], testFiles: string[] }`, output `{ specs, requirements, tests }`.
- specs: entries that have a `requirements.md`.
- requirements: lines matching `^### Requirement \d+`.
- tests: see Decisions for the owner (1). Default: the number of `it(`, `test(`, `it.each(` and `test.each(` call sites declared in `*.test.ts(x)` files, after removing comments. The strip says "test cases declared".
`scripts/write-stats.mjs` reads `.kiro/specs/*`, the test files under `kit`, `apps`, `phantom-handset` and `crew-app`, calls the same counting logic, and writes `src/generated/build-stats.json` (`{ specs, requirements, tests, generatedAt }`). To use one implementation, `countStats` is plain ESM-compatible TypeScript run by `vite`/`vitest`; the script imports a compiled-free `.mjs` twin only if Node 20 cannot run the `.ts` file (see Decisions (2)). It runs from `predev` and `prebuild` in `phantom-handset/package.json` and fails the build with the name of the unreadable source.
`StatsStrip` imports the JSON. The drift test recomputes with the same function and compares.
### 6. Statistic source (Req 6)
In `handset-config.ts`, add a comment and a field:
```ts
// Source: ITU Facts and Figures 2023, "Mobile phone ownership" (Africa region: 63% own a phone, 37% use the Internet).
// https://www.itu.int/itu-d/reports/statistics/2023/10/10/ff23-mobile-phone-ownership/
sourceUrl: 'https://www.itu.int/itu-d/reports/statistics/2023/10/10/ff23-mobile-phone-ownership/',
```
`Landing` renders "Source: <a href={sourceUrl}>ITU 2023</a>", opening in the same tab. A test checks that the digits in `text` equal `ownPercent` and `usePercent`.
Checked while writing this spec: the 2023 page gives 63 and 37 for Africa (I fetched it read-only). Newer ITU editions give higher numbers (search snippets for 2024: 66 and 38; 2025: 66 and 36; one 2026 page: 68 and 42). I did not fetch those pages, so treat them as unchecked. See Decisions (4).
### 7. Performance (Req 7)
- Budget (see Decisions (5)): main JS at or below 90 KB gzip, CSS at or below 20 KB gzip. A vitest test reads `dist/assets` after `vite build` is skipped if `dist` is absent (optional test) and a required pure test checks the budget function. Today's size is recorded first by task 8.1, and the budget is set from the measured size plus the new code, then reported to the owner.
- Fonts: VT323 is already local. Add `<link rel="preload" as="font" type="font/ttf" crossorigin>` in `index.html`, `font-display: swap`, and a fallback `monospace` with `size-adjust` so the swap does not move text. The existing `fonts` folder is the only source. No Google Fonts.
- HeroDemo, StatsStrip and ChipRow have fixed min-heights.
- Lighthouse accessibility is run by hand (task 8.2) because it needs Chrome and is not a dependency. Result is recorded in `docs/lighthouse-handset-polish.md`.
### 8. Rate-limited reply (Req 8)
**Why no kit amendment:** the signal is already available through the public `SafeLogger`. A kit change is not needed.
`server/limit-watch.ts`:
```ts
export function watchLimits(inner: SafeLogger, hits: Map<string, true>): SafeLogger
```
It forwards every event to `inner` unchanged. When `event.event` is `RATE_LIMITED` or `OUTBOUND_LIMITED` and `messageId` is set, it records `hits.set(messageId, true)`. `createDeps` uses it around `createLogger` and exposes `limitHits` in `HandlerDeps`. The handler, after `process()`, sets `rateLimited: true` when `limitHits.has(messageId)` and deletes the id in the existing `finally`. The map only holds ids for the life of one request.
`shared/api.ts`: `SendResponse.rateLimited?: true`. The guard in `transport/guards.ts` accepts `undefined` or a boolean.
Browser: in the reducer, on a `reply` action where `response.rateLimited` is true, set a notice `info` with `copy.rateLimited.replace('{seconds}', String(Math.ceil(limits.rateLimit.windowMs / 1000)))` and do not change the LCD message list. The Announcer reads the notice, as it does for other notices. The copy and the substitution are tested.
Chip protection: the in-flight lock from section 1 prevents the double click from a chip.
Not changed: kit, SMS, USSD. The silence there stays.
STOPped numbers also get `messages: []`. They are not rate-limited, so they get no notice. That is unchanged.
### 9. Per-number sample book (Req 9)
- `keys.ts`: add `bookSeedKey(phone) = oja:bookseed:<phone>`.
- `seed.ts`: split `seedDemo` into `seedPrices(store, clock)` (today's price logic and `SEED_KEY`) and `seedBook(store, clock, phone)`. `seedBook` reads `bookSeedKey(phone)`; if absent and no ledger exists, it applies `ojaConfig.demo.book` (same code as today) and writes the ledger, then the marker last. `makeEnsureSeeded(store, clock, demo)` returns `(phone: string) => Promise<void>`. It shares one promise for prices and one per-phone promise map (cleared on failure). With `demo` false it does nothing.
- `tools.ts`: `ToolDeps.ensureSeeded?: (phone: string) => Promise<void>`; `defineTool` calls it with `input.phoneNumber`.
- `erase.ts`: also deletes `bookSeedKey(phone)`.
- The built-in number goes through the same path and gets the same book, so scripted replays do not change. `ojaConfig.demo.phone` stays for `seedPrices`-independent uses and for the fixture; if nothing else uses it after the change, it stays in the config as the documented built-in number (not removed in this spec).
- The per-phone promise map is bounded by the number of distinct numbers seen in one process. For the public demo this is small. It is cleared on failure only. (See Decisions (3) for what happens after DELETE.)
## Error handling
| Case | Behaviour |
|---|---|
| Build_Stats source unreadable | Build fails, message names the source. |
| Hero Fixture fails to load | Hero shows without the demo. |
| Chip text invalid (test only) | Test fails. At runtime chips come from config. |
| `rateLimited` has a wrong type | Guard rejects the response as a normal bad response. |
| Seeding fails | The tool fails with the kit's generic message. The next call retries. |
## Testing strategy
Required tests (no star in tasks) and optional ones (starred):
| Test | Kind | Required |
|---|---|---|
| Every chip of every profile is GSM-7, one segment, and its dial chip equals the profile's USSD code | property over config + example | Required |
| `quickSend` returns the same plan as typing the same text on Write and pressing Send (any text from the chip set and arbitrary GSM-7 text) | PBT | Required |
| Chips ignored while in flight; double activation sends once | example | Required |
| `plainLabel` is total, non-empty, at most 80 characters and never contains an unmasked 8+ digit run, for any generated event | PBT | Required |
| `countStats` equals the number of generated headings and test call sites, and ignores commented-out calls | PBT | Required |
| Generated `build-stats.json` equals a fresh count of the repo | example | Required |
| `watchLimits` forwards every event and flags only the two codes, for any event sequence | PBT | Required |
| Handler returns `rateLimited: true` for the 11th message in a minute from one number, on `HANDSET_TRACE=off` too, and omits it otherwise | example | Required |
| Guard accepts `rateLimited: true`/absent, rejects `"yes"` | example | Required |
| Reducer shows the rate-limit notice with seconds from the config limits | example | Required |
| Kit untouched (`git diff --stat kit/` empty) | checkpoint step | Required |
| Two different numbers each get their own Sample_Book; changing one does not change the other (any two distinct generated numbers) | PBT | Required |
| DELETE removes the book and the seed marker; the built-in number still has the same book as before | example | Required |
| Existing `seed.test.ts`, fixture drift test, replays | existing | Required |
| ITU numbers in `text` equal `ownPercent` and `usePercent`; `sourceUrl` is https on `itu.int` | example | Required |
| App switcher keys and `aria-selected` | component | Optional (*) |
| Hero demo does not start under reduced motion; starts otherwise | component | Optional (*) |
| Trace panel shows the new title and labels | component | Optional (*) |
| Bundle budget check on `dist` | example | Optional (*) |
| Automated contrast and name check of new controls | example | Optional (*) |
| Lighthouse run by hand | manual | Task, not a test |
Test names follow `.kiro/steering/tech.md`: only a counterexample that fast-check found is called a regression example.
## Requirements traceability
| Req | Sections |
|---|---|
| 1 | 1 |
| 2 | 2 |
| 3 | 3 |
| 4 | 4 |
| 5 | 5 |
| 6 | 6 |
| 7 | 7 |
| 8 | 8 |
| 9 | 9 |
| 10 | Testing strategy, checkpoint |
## Decisions for the owner
None of these blocks the work. Each has a default (my recommendation), and the tasks use it.
1. **How to count tests for the strip.** (a) Count `it`/`test` call sites by script (fast, no dependency, labelled "test cases declared"; `it.each` counts once). (b) Run `vitest list --json` for the real expanded count (exact, but slower and needs a vitest run at build time). **Recommend (a).** The label is honest and the number cannot drift.
2. **Where the counting code lives.** Node 20 cannot run `.ts` directly. (a) Write the counting function as `countStats.mjs` with a `.d.ts` file (one implementation, no tooling). (b) Keep `.ts` and run the script through `vite-node`/`vitest` (adds a moving part). **Recommend (a).**
3. **DELETE of a demo number.** DELETE must remove the seeded book. If the same number writes again, (a) it is seeded again as a new visitor (nothing about the number is kept after DELETE; but a judge who sends DELETE and then "how much does bola owe" sees Bola again), or (b) a tombstone key remembers that this number was deleted (no re-seed, but the store keeps a key with the phone number, which weakens "erase my data"). **Recommend (a).** Add one line to the demo notice docs. This affects privacy, so it is your call.
4. **Statistic edition.** The page is correct for ITU 2023 (63 and 37, verified). Newer ITU editions show different numbers (unverified here). (a) Keep 2023, clearly labelled and linked. (b) Move to the newest edition once you fetch and confirm it, and update `product.md` too. **Recommend (a)** for this spec, because the handoff, `product.md` and the write-up all say 2023.
5. **Bundle budget.** I have not measured the current bundle. **Recommend** measuring first (task 8.1) and setting the budget to the measured size plus 15 percent, rather than the 90 KB gzip placeholder in section 7. Please confirm or give a number.
6. **Rate-limit wording.** The handoff example says "Wait a few seconds". The real window is a sliding 60 seconds, so "a few seconds" can be wrong. **Recommend** "Too many messages. Wait {seconds} seconds and try again." with the seconds computed from the server config (60 today).
7. **Hero demo placement.** (a) A second, separate phone preview in the hero (the live phone is unaffected, but there are two phones on the page). (b) Play the demo on the one live phone (one phone, but the demo changes the screen the visitor may be using). **Recommend (a).**
8. **Hero loop.** Play once and stop on the last frame (recommended, simpler for WCAG 2.2.2), or loop with a pause button.
9. **Strip links.** The specs folder and write-up links point at `main` on the repo URL from Handset_Config (`.kiro/specs`, `docs/submission/kiro-writeup.md`). Confirm the branch name and that the write-up path is final. Only if a link target does not exist at submission time, I would remove that link.
10. **Chip wording.** The handoff chips are used as written. "Bola owes me 5000" changes the demo book of the visitor's own number only. Confirm that a click that writes data is acceptable on a chip.
11. **Task order.** The handoff says to start after the Blackout Line handset swap. The tasks assume it is done (the Blackout Line chips need the live app). Tell me if you want the Oja Ghost half first.
