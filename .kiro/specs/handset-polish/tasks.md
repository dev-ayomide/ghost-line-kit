# Implementation Plan: handset-polish
## Overview
This plan polishes the first 30 seconds of a judge's visit and fixes two bugs. It changes `phantom-handset` and `apps/oja-ghost`. It does not change `kit`, adds no dependency, and edits no file in `docs/` except the Lighthouse record in task 8.2.
Order: the two bug fixes first (server and app, small and independent), then the pure modules, then the UI, then performance checks and the final checkpoint. Start after the Blackout Line handset swap.
Tests without a star are **required**. Tasks marked `*` are **optional** example or component tests. Every choice below uses the recommendation in `design.md`, "Decisions for the owner". If the owner decides differently, only the task named in brackets changes.
## Tasks
### 1. Rate-limited reply on the handset
- [x] 1.1 Detect rate-limit refusals in the server
  - Create `phantom-handset/server/limit-watch.ts` with `watchLimits(inner, hits)` as in design section 8. Forward every event to `inner` unchanged. Record `messageId` for the events `RATE_LIMITED` and `OUTBOUND_LIMITED`
  - In `server/wire.ts`, wrap the logger with it and add `limitHits` to `HandlerDeps`
  - In `server/handler.ts`, set `rateLimited: true` on the response when the message id is in `limitHits`, and delete the id in the existing `finally`. Omit the field otherwise. Do not depend on `HANDSET_TRACE`
  - Add `rateLimited?: true` to `SendResponse` in `shared/api.ts`. Do not edit `kit/`
  - _Requirements: 8.1, 8.2, 8.6, 8.7_
- [x] 1.2 Write the required PBT for `watchLimits` in `phantom-handset/test/limit-watch.pbt.test.ts`
  - **Property:** for any sequence of log events, the inner logger receives every event unchanged and in order, and only message ids of events with the two codes are recorded
  - _Requirements: 8.2_
- [x] 1.3 Write the required handler example test in `phantom-handset/test/rate-limited.test.ts`
  - Sending 11 messages from one number in a minute gives `rateLimited: true` on the over-limit response and none before. Repeat with `HANDSET_TRACE=off`
  - The response body never contains the message text or the full number
  - A different number is not affected
  - _Requirements: 8.1, 8.2, 8.7_
- [x] 1.4 Accept and show `rateLimited` in the browser
  - In `src/transport/guards.ts`, accept an optional boolean `rateLimited` and reject other types
  - In `src/state/reducer.ts`, on a reply with `rateLimited`, show an info notice from `copy.rateLimited` with `{seconds}` computed from `limits.rateLimit.windowMs` of the server config. The Announcer reads it. No copy of the window in the browser
  - Add `rateLimited: 'Too many messages. Wait {seconds} seconds and try again.'` to Handset_Config [Decision 6]
  - _Requirements: 8.3, 8.4, 8.5, 8.8_
- [x] 1.5 Write the required example tests for the guard and the reducer in `phantom-handset/test/rate-limited-ui.test.ts`
  - Guard accepts `true` and absent, rejects `"yes"`
  - Reducer shows the notice with the seconds from the config (change the limit in the test config and see the number change). An empty `messages` array without the flag behaves as before
  - _Requirements: 8.3, 8.4, 8.5, 8.8_
### 2. Sample debt book for every number
- [x] 2.1 Seed the Sample_Book per number in `apps/oja-ghost`
  - `keys.ts`: add `bookSeedKey(phone)`
  - `seed.ts`: split into `seedPrices` and `seedBook(store, clock, phone)` as in design section 9. Never overwrite an existing ledger. Write the marker last. Keep the demo flag on every seeded ledger
  - `makeEnsureSeeded` returns `(phone) => Promise<void>`: one shared promise for prices, one promise per phone, cleared on failure, nothing when `demo` is false
  - `tools.ts`: `ensureSeeded?: (phone: string) => Promise<void>`, called with `input.phoneNumber`. `index.ts`: pass the new function
  - `erase.ts`: also delete `bookSeedKey(phone)` [Decision 3, option (a)]
  - Stay inside the app and use only `@ghostline/kit`. Keep `ojaConfig.demo.phone` in config
  - _Requirements: 9.1 to 9.8_
- [x] 2.2 Write the required PBT in `apps/oja-ghost/test/seed-per-number.pbt.test.ts`
  - **Property:** for any two distinct generated numbers, after each runs a tool, each has its own Sample_Book equal to `ojaConfig.demo.book`, and a change to one book (owe, paid, DELETE) leaves the other book equal
  - **Property:** seeding the same number twice, in any order with other numbers, gives the same book as seeding it once
  - _Requirements: 9.1, 9.3, 9.9_
- [x] 2.3 Write the required example tests in `apps/oja-ghost/test/seed.test.ts` (extend the existing file) and `erase.test.ts`
  - With demo off, no book key is written
  - DELETE leaves no `book`, `bookseed`, `lang`, `flow`, `rem` key for the number, and the other number is untouched
  - The built-in number has the same book as before the change
  - A ledger that exists before first use is not overwritten
  - Name these honestly as edge cases (written from reasoning, not found by a property test)
  - _Requirements: 9.3, 9.5, 9.6, 9.7_
- [x] 2.4 Checkpoint: run `pnpm test`. The existing Oja Ghost tests, the scripted replays and the fixture drift test pass unchanged. If a fixture needs re-recording, stop and ask the owner
  - _Requirements: 9.6, 10.1, 10.5_
### 3. Statistic source and stats counting
- [x] 3.1 Add the source to the statistic
  - In `handset-config.ts`, add the comment and `sourceUrl` from design section 6. In `Landing.tsx`, render the label "ITU 2023" as a link to `sourceUrl`
  - Keep the numbers 63 and 37 and the sentence [Decision 4, option (a)]
  - _Requirements: 6.1, 6.2, 6.3_
- [x] 3.2 Write the required example test in `phantom-handset/test/stat-source.test.ts`
  - The digits in `stats.text` equal `ownPercent` and `usePercent`. `sourceUrl` is an `https` URL on `www.itu.int`. The rendered label is a link to it
  - _Requirements: 6.2, 6.3, 6.4_
- [x] 3.3 Write the pure counting module `phantom-handset/src/stats/countStats.mjs` with `countStats.d.ts`
  - Count specs, requirements and test call sites as in design section 5. Strip comments before counting test calls [Decisions 1 and 2, options (a)]
  - _Requirements: 5.3, 5.4, 5.9_
- [x] 3.4 Write the required PBT in `phantom-handset/test/count-stats.pbt.test.ts`
  - **Property:** for generated spec folders and test files, the counts equal the numbers of generated headings and call sites, and commented-out calls and headings inside code fences are not counted
  - _Requirements: 5.3, 5.4_
- [x] 3.5 Write `phantom-handset/scripts/write-stats.mjs` and wire it
  - Read the repo files, call `countStats`, write `src/generated/build-stats.json`. Fail with the name of an unreadable source and write nothing
  - Add `predev` and `prebuild` to `phantom-handset/package.json` (scripts only, no dependency). Ignore `phantom-handset/src/generated/` in `.gitignore`. Do not touch the `.kiro` line
  - _Requirements: 5.2, 5.5, 5.8_
- [x] 3.6 Write the required drift test in `phantom-handset/test/build-stats.test.ts`
  - Running the script's counting over the real repo equals the JSON the script wrote. A missing source makes the script fail and write nothing
  - _Requirements: 5.5, 5.8_
### 4. Quick-start chips and app switcher
- [x] 4.1 Add chip and tab config
  - In `handset-config.ts`, add `chips` to each `AppProfile` (texts from the handoff, dial chip value taken from the profile's `ussdCode`), the switcher tab names, the in-flight and scripted-mode reason copy
  - Create `src/chips/chips.ts` with `chipsFor` and `validateChip`
  - _Requirements: 1.1 to 1.3, 1.9, 1.10, 2.6_
- [x] 4.2 Write the required property and example tests in `phantom-handset/test/chips.pbt.test.ts`
  - **Property:** for any chip of any profile and for the real server limits, `validateChip` returns no problem (GSM-7, one segment, no naira sign)
  - **Property:** for any generated invalid text (non-GSM-7 character or over one segment), `validateChip` returns a problem
  - The dial chip value equals the profile's `ussdCode`. Oja Ghost has exactly the four chips of the handoff and Blackout Line the four of the handoff
  - _Requirements: 1.2, 1.3, 1.9_
- [x] 4.3 Add `quickSend`, `quickDial` and the in-flight lock to the reducer and hook
  - Each action moves to the Write or Dial screen and returns the same `Plan` as Send or Call. No second send function. Ignore chips while `pending`. A chip pressed during an open USSD session follows the existing session-end behaviour
  - _Requirements: 1.4 to 1.6, 1.8_
- [x] 4.4 Write the required PBT and example tests in `phantom-handset/test/quick-send.pbt.test.ts`
  - **Property:** for any GSM-7 text, `quickSend` gives the same plan (same request) as typing the text on Write and pressing Send, from any starting screen
  - Example: activating a chip twice while pending sends once. A dial chip gives the same plan as the Keypad Call key. In scripted mode a chip not in the Fixture is disabled and the reason is shown
  - _Requirements: 1.4, 1.5, 1.6, 1.8, 1.10_
- [x] 4.5 Build `ChipRow` and `AppSwitcher`, and place them
  - Real `button` elements with text labels, at least 44 px high, wrap on small screens. Tabs with roving `tabindex`, arrow keys, Home and End, `aria-selected`. The switcher dispatches the existing `selectApp` action and keeps the Visitor_Number
  - Use existing tokens (contrast), focus ring and Handset_Config copy. Respect Reduced_Motion
  - _Requirements: 1.7, 1.11, 1.12, 2.1 to 2.5_
- [ ]* 4.6 Write optional component tests in `phantom-handset/test/chip-row.test.tsx` and `app-switcher.test.tsx`
  - Chips are buttons reachable by Tab and sent with Enter and Space. The reply is announced. Two clicks from first load send a message. Arrow keys move the tab, `aria-selected` is right, Home, Apps and the tabs show the same app
  - _Requirements: 1.7, 1.11, 1.12, 2.1 to 2.5_
### 5. Trace panel in plain words
- [x] 5.1 Add `src/trace/traceLabel.ts` and update the panel
  - `plainLabel(event)` pure and total, as in design section 4. Tool and reasoning label tables go in Handset_Config. Title "What the agent is doing". Keep raw title and summary in a `<details>` per step. Keep masking, live region and the "trace is off" message
  - _Requirements: 4.1 to 4.7_
- [x] 5.2 Write the required PBT in `phantom-handset/test/trace-label.pbt.test.ts`
  - **Property:** for any generated event (any type, any tool name, any title, with and without `ok`), `plainLabel` returns a non-empty string of at most 80 characters, and it contains no digit run of 8 or more that is not in masked form
  - Example: every tool of `oja-ghost` and `blackout-line` has a label (no fallback)
  - _Requirements: 4.2, 4.3, 4.4_
- [ ]* 5.3 Write an optional component test in `phantom-handset/test/trace-panel.test.tsx`
  - The panel has the new title, shows one label per event and keeps the raw detail
  - _Requirements: 4.1, 4.5, 4.6_
### 6. Hero demo
- [x] 6.1 Build `src/landing/HeroDemo.tsx`
  - Separate `useAutoplay` and `ScriptedTransport` instance, read-only `Lcd`, plays once, Pause/Play button, hidden transcript, "Try it yourself" button that stops the demo and focuses the live phone (smooth scroll only if motion is allowed). Silent by default. Demo_Label shown. Fixed box size. No render on Fixture failure [Decisions 7 and 8]
  - Under Reduced_Motion: do not start, show the last frame and a Play button
  - _Requirements: 3.1 to 3.10_
- [ ]* 6.2 Write optional component tests in `phantom-handset/test/hero-demo.test.tsx`
  - With reduced motion set, no timer starts and the last frame shows. Without it, the demo starts and stops on the last frame. Pause works by keyboard. Live phone state is unchanged by the demo. A broken Fixture shows no error
  - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.9, 3.10_
### 7. "How it was built" strip
- [x] 7.1 Build `src/landing/StatsStrip.tsx` and place it below the three cards
  - Read `build-stats.json`. Show the three numbers with what each counts ("test cases declared", and so on). Links: specs folder, write-up, repository, with link text that names the target [Decision 9]. Fixed height
  - _Requirements: 5.1, 5.6, 5.7_
- [ ]* 7.2 Write an optional component test in `phantom-handset/test/stats-strip.test.tsx`
  - The numbers shown equal the JSON, no number is typed in the component source, and the three links exist
  - _Requirements: 5.1, 5.2, 5.7_
### 8. First load and accessibility
- [x] 8.1 Measure and set the budget
  - Run `pnpm --filter phantom-handset build` before and after the work. Record the gzip size of the main JS and CSS. Set the budget as measured size plus 15 percent in a constant, and tell the owner the numbers [Decision 5]
  - Add the font preload, `font-display: swap` and the metric-matched fallback in `index.html` and `tokens.css`
  - _Requirements: 7.1, 7.2, 7.3, 7.4_
- [ ] 8.2 Run Lighthouse by hand (owner: steps are in `docs/lighthouse-handset-polish.md`, not run by Kiro)
  - Run Lighthouse (mobile and desktop) on the built landing page and the phone. The accessibility score must be 95 or higher. Fix any issue in new controls. Record scores, date and the commit in `docs/lighthouse-handset-polish.md`. Do not edit `docs/kiro-log.md`
  - _Requirements: 7.5, 7.6_
- [ ]* 8.3 Write optional checks in `phantom-handset/test/budget.test.ts` and `a11y-new-controls.test.tsx`
  - Budget: skip when `dist` is absent, otherwise compare sizes with the constant. Controls: every new button, tab and link has an accessible name, and the foreground and background token pairs used by new styles meet 4.5:1 (3:1 for large text and focus rings)
  - _Requirements: 7.1, 7.6_
### 9. Final checkpoint
- [x] 9.1 Run the checks and report
  - `pnpm test` and `pnpm test:pbt` pass. `pnpm typecheck` passes. `git diff --stat kit/` is empty. No `package.json` gained a dependency. `phantom-handset/src` has no runtime import of `@ghostline/kit`, `node:*` or `@aws-sdk/*` (the `check-app-imports` hook passes). The Demo_Label shows on the landing page, the LCD and the first Oja Ghost reply. Scripted replays still use the built-in number
  - Report to the owner: the budget numbers, the Lighthouse scores, and any decision whose default turned out wrong
  - _Requirements: 6.5, 10.1 to 10.6_
## Implementation notes (groups 1 to 5, 2026-11-29)
Where the code differs from `design.md`. None of these changes a requirement.
- Rate limit (1.4): the notice is raised in `executePlan` (`state/useHandset.ts`) as an `sms/error` or `ussd/error` action, using `state/rateLimit.ts`, not in the reducer. The `rateLimited` flag is dropped before a reply is stored, so a rate-limited send is not shown as sent. The Handset_Config key is `copy.errors.rateLimited` (it existed, unused, with "1 min" typed in) plus `rateLimitedUnknown` for when the window is not loaded yet.
- Per-number book (2.1): `seedDemo` is gone. The shared prices are `seedPrices`, the book is `seedBook`. The per-phone promise is not kept after it settles, so the marker in the store decides and a number is seeded again after DELETE (decision 3a). Two existing tests assumed an empty book for non-built-in numbers and were updated: `phantom-handset/test/oja-swap.test.ts` and `visitor.test.ts`.
- Stats (3.5): `dev`, `build`, root `test` and root `test:pbt` call `node scripts/write-stats.mjs` directly instead of `predev`/`prebuild`, so it does not depend on the package manager running pre-scripts.
- Chips (4.3): chip actions plan through `state/plan-action.ts` (`planFor`), which plans the Call key's request after the reducer has put the chip text on screen. `plan.ts` is unchanged.
- Chips (4.5): the Chip_Row sits beside the phone and wraps below it on narrow screens, in one flex row (`styles/chips.css`), not at a fixed 900 px breakpoint.
- Trace labels (5.1): a reasoning title that matches no pattern gets the generic "Working on it", not a shortened copy of the title, so a label can never echo free text. The raw title is in the details.

## Implementation notes (groups 6 to 9, 2026-11-29)
- Hero (6.1): the demo replays three USSD steps of the Oja Ghost fixture (`*384#`, `1`, `2`), chosen in `copy.landing.hero.steps`. SMS steps were not used because a scripted SMS reply shows only "New message" on the LCD, not the reply text. `useHandset({ scripted: true })` gives the hero its own handset: scripted from the start, no URL read, no visitor number, no network. The existing "Try it" button now reads "Try it yourself" and pauses the demo before it moves focus to the live phone.
- Reduced motion: the demo does not start. A text frame with the last step and a "Play demo" button show instead. Pressing Play plays it without pauses.
- Strip (7.1): `pnpm typecheck` in `phantom-handset` also runs the stats script first, because `StatsStrip` imports the generated JSON.
- Budget (8.1): baseline is the build of commit 32b9be9 (before this spec's code): JS 93,328 B and CSS 6,146 B gzip (Node `zlib` default level). Limits with 15 percent: JS 107,328 B, CSS 7,068 B. Now: JS 96,178 B, CSS 6,613 B. Stored in `phantom-handset/bundle-budget.json`, checked with `pnpm --filter phantom-handset budget` (`scripts/check-budget.mjs`, run after a build). There is no test for it; the starred 8.3 would add one.
- Fonts (8.1): `VT323` already had `font-display: swap` and a size-adjusted local fallback. The only addition is the preload link in `index.html` (Vite rewrites it to the hashed file in `dist`).
- 8.2: Kiro did not run Lighthouse. A headless Chrome screenshot of the hero (normal and reduced motion) was taken to check the layout.
