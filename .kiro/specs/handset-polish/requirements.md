# Requirements Document
## Introduction
`handset-polish` is a small spec for the first 30 seconds of a judge's visit to the Phantom Handset. Today a judge must open Home, Messages, Write message and type with multi-tap before anything happens. This spec adds one-click example messages, an app switcher, a self-playing hero demo, a plain-English trace panel and a "How it was built" strip with real numbers. It also fixes two bugs that a judge hits quickly: a silent reply when the inbound rate limit is hit, and an empty debt book for every visitor except the built-in demo number.
It changes `phantom-handset` and `apps/oja-ghost`. It does not change `kit`.
Source: `docs/HANDOFF-TO-KIRO.md`, sections "UI polish for judges", "Silent reply when the inbound rate limit is hit" and "Demo debt book is only seeded for the built-in number". Do this spec after the Blackout Line handset swap.
Rules from earlier specs and steering that stay binding:
1. **Pure UI client.** `phantom-handset/src` never imports `@ghostline/kit` at runtime (`import type` only), never imports `node:*` or `@aws-sdk/*`, and talks to the server over HTTP only.
2. **WCAG 2.2 AA.** Every new control is keyboard reachable, has a visible focus ring and a text label, and meets the colour contrast of the existing tokens.
3. **Reduced motion.** Under `prefers-reduced-motion: reduce`, nothing new moves or plays on its own.
4. **Demo labels kept.** The "demo" label on the page, on the LCD and in the first Oja Ghost reply stays visible.
5. **GSM-7 limits.** Every text the handset sends fits the channel limits from the server config, and replies use the plain letter N, not the naira sign.
6. **No new dependencies.** Anything that would need one is asked in `design.md`, "Decisions for the owner".
7. **Limits are read from the server.** The browser has no copy of a channel limit or of the rate-limit window.
Verification of the landing-page statistic was done while writing this spec. ITU "Facts and Figures 2023", page "Mobile phone ownership" (`https://www.itu.int/itu-d/reports/statistics/2023/10/10/ff23-mobile-phone-ownership/`), fetched read-only, says: "In the Africa region, where 63 per cent of the population own a mobile phone but only 37 per cent use the Internet, the gap is 26 percentage points." Both numbers are confirmed. Requirement 6 records the link and the exact scope of the claim.
Property-based tests are required where a module is pure (chips, trace labels, stats counting, per-number seeding). Component and end-to-end checks are example tests and are optional (marked `*` in `tasks.md`).
## Glossary
- **Phantom_Handset**: the browser app in `/phantom-handset`.
- **Phone_UI**, **LCD**, **Keypad**, **Handset_Config**, **Demo_Label**, **Reduced_Motion**, **Trace_Panel**, **Split_View**, **Fixture**: as defined in the `phantom-handset` spec.
- **Quick_Start_Chip**: a button in the Chip_Row that sends one example message or dials one code.
- **Chip_Row**: the row of Quick_Start_Chips next to the phone.
- **App_Switcher**: the two tabs above the phone that choose the selected app.
- **Selected_App**: the App_Profile the phone is currently talking to.
- **Send_Path**: the code path that the Write screen uses to send a message: the same reducer action, plan and transport.
- **Hero_Demo**: the self-playing scripted conversation in the hero of the landing page.
- **Plain_Label**: a one-line English description of one Trace_Event, such as "Looking up the price of rice".
- **Build_Stats**: a JSON file written by a script at build time with the number of specs, requirements and tests.
- **Stats_Strip**: the "How it was built" strip below the three cards on the landing page.
- **Rate_Limited_Reply**: the empty reply that the kit produces when the sender is over the inbound or outbound rate limit.
- **Sample_Book**: the labelled demo debt book (Bola, Mama Ife, Chidi) in `ojaConfig.demo.book`.
- **Visitor_Number**: the per-browser fake phone number from `src/state/visitor.ts`.
## Requirements
### Requirement 1: Quick-start chips
**User Story:** As a judge, I want to click an example message and see the reply, so that I can try the product without typing.
#### Acceptance Criteria
1. THE Phantom_Handset SHALL show a Chip_Row next to the phone, listing for the Selected_App between 3 and 4 Quick_Start_Chips, read from Handset_Config.
2. THE Chip_Row for Oja Ghost SHALL contain "price rice mile12", "how much does bola owe", "Bola owes me 5000" and a dial chip for `*384#`.
3. THE Chip_Row for Blackout Line SHALL contain "77002", "SHELTER", "SIMULATE" and a dial chip for `*385#`.
4. WHEN a text chip is activated, THE Phantom_Handset SHALL put the chip text on the Write screen and send it through the Send_Path, and SHALL show the reply on the LCD in the same way as a typed message.
5. WHEN a dial chip is activated, THE Phantom_Handset SHALL dial the chip's USSD code through the same path as the Keypad Call key.
6. WHEN a chip is activated while the phone shows any screen, THE Phantom_Handset SHALL move to the Write screen first, and SHALL NOT lose an open USSD session without the normal session-end behaviour.
7. THE Quick_Start_Chips SHALL be `button` elements with a visible text label, reachable with the Tab key and activated with Enter or Space.
8. WHILE a request is in flight, THE Chip_Row SHALL set its buttons to `aria-disabled="true"` and SHALL ignore activations, so that a double click sends one message.
9. THE text of every text chip SHALL be GSM-7 and fit in one SMS segment, as counted by the existing `smsCounter` with the limits from the server config.
10. WHEN the Handset_Mode is `scripted`, THE Phantom_Handset SHALL disable every chip whose text is not an input of the loaded Fixture and SHALL show the reason as visible text.
11. WHEN a chip is activated, THE Announcer SHALL announce the reply in the same way as for a typed message.
12. THE Phantom_Handset SHALL let a first-time visitor on the default app send a message in at most 2 clicks and no typing.
### Requirement 2: App switcher
**User Story:** As a judge, I want to change between the two apps in one click, so that I do not have to find them under Home and Apps.
#### Acceptance Criteria
1. THE Phantom_Handset SHALL show an App_Switcher above the phone with one tab for each App_Profile (Oja Ghost, Blackout Line), built as a `role="tablist"` with `role="tab"` buttons and `aria-selected`.
2. THE App_Switcher SHALL support the Left and Right arrow keys, Home and End to move between tabs, with only the selected tab in the Tab order.
3. WHEN a tab is activated, THE Phantom_Handset SHALL set the Selected_App with the same state action that Home, Apps uses, so that the LCD shows the new app name and the Chip_Row shows the chips of the new app.
4. WHEN the Selected_App changes, THE Phantom_Handset SHALL end any open USSD session of the previous app with the existing session-end behaviour, and SHALL keep the Visitor_Number unchanged.
5. THE App_Switcher and Home, Apps SHALL always show the same Selected_App.
6. THE App_Switcher tab names SHALL come from Handset_Config.
### Requirement 3: Hero demo
**User Story:** As a judge, I want to see the product working as soon as the page loads, so that I understand it before I click.
#### Acceptance Criteria
1. WHEN the landing page loads and Reduced_Motion is not set, THE Phantom_Handset SHALL play the Hero_Demo once, using the existing Fixture replay (`ScriptedTransport`) and without any network request.
2. THE Hero_Demo SHALL be silent: it SHALL make no sound unless the visitor turns sound on, and sound SHALL be off by default.
3. WHILE Reduced_Motion is set, THE Phantom_Handset SHALL NOT start the Hero_Demo on its own, and SHALL show the last frame of the conversation as static text together with a "Play" button.
4. THE Hero_Demo SHALL have a Pause or Play button, reachable with the keyboard, with a text label that changes with the state.
5. WHEN the Hero_Demo ends, THE Phantom_Handset SHALL stop on the last frame and SHALL NOT loop.
6. THE Hero_Demo SHALL carry the Demo_Label.
7. THE Hero_Demo SHALL provide the whole conversation as text for screen readers (a visually hidden transcript), and SHALL NOT announce each step as it plays.
8. THE hero SHALL show a "Try it yourself" button. WHEN it is activated, THE Phantom_Handset SHALL stop the Hero_Demo, move keyboard focus to the live phone and scroll it into view without animation under Reduced_Motion.
9. THE Hero_Demo SHALL use its own state, and SHALL NOT change the live phone's screen, session or Visitor_Number.
10. IF the Fixture cannot be loaded, THEN THE Phantom_Handset SHALL show the hero without the demo and SHALL NOT show an error.
### Requirement 4: Trace panel in plain words
**User Story:** As a judge, I want to read what the agent does in plain English, so that I do not have to decode tool names.
#### Acceptance Criteria
1. THE Trace_Panel SHALL have the visible title "What the agent is doing", from Handset_Config.
2. THE Trace_Panel SHALL show each Trace_Event as one Plain_Label of at most 80 characters, built by a pure function from the event's `type`, `tool`, `ok` and `title`.
3. THE Plain_Label function SHALL return a non-empty label for every Trace_Event, including a tool name it has no label for.
4. THE Plain_Label function SHALL NOT output a phone number except in the masked form that the event already holds, and SHALL NOT output a message body.
5. THE Trace_Panel SHALL keep the raw event title and summary available (in a collapsible detail on each step), so that nothing the server sent is hidden.
6. THE Trace_Panel SHALL keep its existing masked numbers, its live region behaviour and its keyboard behaviour.
7. WHILE the server has trace off (`trace: false` in the config response), THE Trace_Panel SHALL keep the existing "trace is off" message.
### Requirement 5: "How it was built" strip
**User Story:** As a judge, I want to see real numbers about how the project was built, so that I can trust them.
#### Acceptance Criteria
1. THE Stats_Strip SHALL appear below the three cards on the landing page and SHALL show the number of specs, the number of requirements and the number of tests.
2. THE numbers SHALL come from a Build_Stats JSON file written by a script at build time, and SHALL NOT be typed in any source file.
3. THE script SHALL count specs as the folders in `.kiro/specs` that contain a `requirements.md`, requirements as the `### Requirement` headings in those files, and tests as defined in `design.md`.
4. THE script SHALL be a pure counting function over file contents, plus a thin wrapper that reads files, so that the counting can be tested.
5. IF the script cannot read a source, THEN THE build SHALL fail with a message that names the source, and SHALL NOT write a Build_Stats with a made-up number.
6. THE Stats_Strip SHALL show, next to the numbers, what each number counts (for example "test cases declared in the repo"), so that it claims nothing a file does not show.
7. THE Stats_Strip SHALL link to the specs folder, the write-up and the repository, with link text that names the destination.
8. THE script SHALL run before `dev` and `build` so that the JSON cannot be older than the repo, and a test SHALL fail when the committed or generated JSON differs from a fresh count.
9. THE script SHALL use only Node built-ins.
### Requirement 6: Source for the statistic
**User Story:** As a reader, I want to check where the statistic comes from, so that I can trust it.
#### Acceptance Criteria
1. THE landing page statistic SHALL keep the numbers 63 and 37, which the ITU page `https://www.itu.int/itu-d/reports/statistics/2023/10/10/ff23-mobile-phone-ownership/` states for the Africa region in Facts and Figures 2023.
2. THE source URL SHALL be in the code comment next to the numbers in `handset-config.ts` and in the Handset_Config as `sourceUrl`.
3. THE rendered source label "ITU 2023" SHALL be a link to `sourceUrl` with visible text.
4. THE sentence SHALL stay within what the source says: ITU says "population" and the report measures people aged 10 and over, so the Handset_Config SHALL hold the wording as `text` and a test SHALL check that `ownPercent` and `usePercent` equal the numbers in the sentence.
5. IF the source cannot be checked again before release, THEN the owner SHALL be told (see Decisions for the owner in `design.md`).
### Requirement 7: Performance and first load
**User Story:** As a judge on a slow connection, I want the page to load quickly and stay still, so that I can start at once.
#### Acceptance Criteria
1. THE production build of `phantom-handset` SHALL keep the main JavaScript bundle at or below the budget in `design.md` (gzip), and the build report SHALL be compared with the budget in a test.
2. THE Phantom_Handset SHALL load its fonts from its own origin, with `font-display: swap` and a metric-matched fallback, and SHALL preload the LCD font, so that text does not shift when the font arrives.
3. THE Hero_Demo and the Stats_Strip SHALL reserve their space with fixed dimensions, so that they cause no layout shift.
4. THE Hero_Demo code SHALL load without adding a new network dependency.
5. THE landing page SHALL reach a Lighthouse accessibility score of 95 or higher in a mobile and a desktop run, recorded in `docs/` with the date.
6. THE new controls SHALL pass an automated check for names, roles, focus order and contrast (see tasks).
### Requirement 8: Visible line when the handset is rate limited
**User Story:** As a judge, I want to see a message when I send too fast, so that the phone does not look broken.
#### Acceptance Criteria
1. WHEN the Dev_Server handles a message and the kit's rate limiter refuses it (inbound or outbound), THE Dev_Server SHALL set `rateLimited: true` in the response body, and SHALL otherwise omit the field.
2. THE Dev_Server SHALL detect the refusal from the kit's logger events `RATE_LIMITED` and `OUTBOUND_LIMITED` for the message id, using only the public kit API, and SHALL do so even when `HANDSET_TRACE=off`.
3. WHEN the response has `rateLimited: true`, THE Phantom_Handset SHALL show a short notice on the LCD and in the Announcer: "Too many messages. Wait {seconds} seconds and try again.", from Handset_Config, with `{seconds}` computed from the rate-limit window in the server config.
4. THE Phantom_Handset SHALL NOT hold its own copy of the rate-limit window.
5. THE Phantom_Handset SHALL treat an empty `messages` array without `rateLimited` as it does today.
6. THE change SHALL NOT edit `kit/` and SHALL NOT change what SMS or USSD senders receive, so that silence on those channels keeps protecting people from SMS cost abuse.
7. THE response SHALL NOT contain the message body, the full phone number or a stack trace.
8. THE guard that validates the response SHALL accept the optional `rateLimited` boolean and reject any other type.
### Requirement 9: Sample debt book for every visitor number
**User Story:** As a judge with my own fake number, I want the sample debt book to be there, so that "how much does bola owe" works.
#### Acceptance Criteria
1. WHEN Oja Ghost runs in demo mode and a tool runs for a phone number for the first time, THE app SHALL seed the Sample_Book for that number, keyed by that number, and SHALL NOT change any other number's book.
2. THE seeded Sample_Book SHALL carry the demo flag, and the first reply SHALL keep the demo notice.
3. THE seeding SHALL NOT overwrite a ledger that already exists for the number.
4. THE seeding of shared prices SHALL stay global and happen once, as today.
5. WHEN a number sends DELETE, THE app SHALL remove that number's book and its seed marker, so that no key of the app for that number remains.
6. WHEN the built-in number `+2340000005678` is used, THE app SHALL give it the same Sample_Book as before, so that the scripted replays and the fixture drift test are unchanged.
7. WHEN `demo` is false, THE app SHALL NOT seed any book.
8. THE change SHALL stay inside `apps/oja-ghost` and use only the public `@ghostline/kit` API.
9. A test SHALL show that two different numbers each get their own Sample_Book, and that a change to one book does not affect the other.
### Requirement 10: Existing behaviour stays
**User Story:** As the owner, I want the existing rules and tests to keep passing, so that polish does not break the demo.
#### Acceptance Criteria
1. THE `pnpm test` run SHALL pass with all tests that passed before this spec.
2. THE `phantom-handset/src` folder SHALL still contain no runtime import of `@ghostline/kit`, `node:*` or `@aws-sdk/*`, and the hook `check-app-imports` SHALL pass.
3. THE `package.json` files SHALL list no new dependency or dev dependency.
4. THE Demo_Label SHALL still be shown on the landing page, on the LCD and in the first Oja Ghost reply.
5. THE scripted replays SHALL still use the built-in number and SHALL NOT use the Visitor_Number.
6. THE new copy SHALL be in Handset_Config, and new Oja Ghost copy SHALL be in app config.
