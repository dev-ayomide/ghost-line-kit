# Handoff to Kiro

Feature work Claude Code found that Kiro should build. Format: spec, task, what, why.


- spec: kit-core, task 2.4 (cleanup): `kit/src/format/menu.ts` imports `'../limits'` without the `.js` extension, unlike split.ts and reply.ts. Make it consistent. Why: style consistency; found by Claude Code during group 2 verification (2026-11-18).

## 2026-11-21: Oja Ghost parser misroutes "how much does bola owe" (spec: oja-ghost, task 7.1 / 7.2)
Found by driving the real app through the handset server. Message `how much does bola owe` is classified as `price` and replies "I do not know that item". It should read the debtor balance (the `book`/ledger query path). Likely cause: a `how much` pattern in `parse.ts` that wins over the balance query. Please fix in `parse.ts`, add an example test in `parse.test.ts` (task 7.2 is optional, but add this case and a few phrasing variants: "how much bola owe me", "bola balance", "wetin bola owe"), and re-check the order of patterns.
Also worth a look: `price of garri` with no market replies "I do not know that market"; consider asking which market or defaulting to a nearby one, since this is the demo's first message.

## 2026-11-29: Phantom Handset should use a per-visitor fake number (spec: phantom-handset, handset-config / state)
On the public live URL every visitor sends from the same fake number `+2340000005678`, so all judges share one debt book and one conversation state. Please generate a random fake sender per browser (inside the allowed `+2340` plus 9 digits range, kept in `sessionStorage` or `localStorage`, shown masked on screen as today) and make the scripted replays unaffected. Add a test. The server side already accepts any number in that range.

## 2026-11-29: UI polish for judges (new small spec: `handset-polish`; do after the Blackout Line handset swap)
Audited the live page (landing and handset at 1440x900). The look is already strong (graveyard of dead phones, LCD, tasteful dark theme). The gaps are about the first 30 seconds of a judge's visit. Please write a short Kiro spec (requirements, design, tasks, with the property or example tests it needs) for these, keeping every existing rule (browser UI stays a pure HTTP client, WCAG AA, reduced motion, demo labels, GSM-7 limits on anything that is sent):

1. **One-click quick starts next to the phone.** Today a judge must go Home, Messages, Write message and then type with multi-tap or the keyboard. Add a row of chips under or beside the phone: for the selected app, 3 to 4 example messages that, when clicked, place the text in the Write screen and send it (for Oja Ghost: "price rice mile12", "how much does bola owe", "Bola owes me 5000"; for Blackout Line: "77002", "SHELTER", "SIMULATE"). Plus a "Dial *384#" / "Dial *385#" chip. Chips are real buttons with labels, keyboard reachable, and use the same send path as the keypad.
2. **App switcher above the phone.** Two tabs (Oja Ghost, Blackout Line) instead of only Home > Apps. The selected app name already shows on the LCD.
3. **A visible hero demo.** The hero (top of the landing page) should show the product working without a click: a small self-playing scripted conversation on the phone (use the existing scripted replay, autoplay muted by default, paused under `prefers-reduced-motion`), with a clear "Try it yourself" button.
4. **Trace panel in plain words.** In split view, title the panel "What the agent is doing" and show each step with a one-line plain-English label (the data is already in the trace events). Keep masked numbers.
5. **"How it was built" strip.** Below the three cards, a strip with REAL numbers read at build time from the repo, not typed by hand: number of specs, number of requirements, number of tests (read from a generated JSON that a script writes, so it cannot drift). Links to the specs folder, the write-up and the repo. Do not claim anything a file does not show.
6. **Source check on the statistic.** The landing page says "In Africa, 63% of people own a mobile phone, but only 37% use the internet. Source: ITU 2023". Please verify both numbers against the ITU source and either confirm with a link in the code comment or reword to the numbers that source supports. Report back what you found.
7. **Performance and first load.** Keep the JS bundle small, make sure fonts do not cause layout shift, and check Lighthouse accessibility is 95 or higher.

Acceptance: a first-time visitor can send a message to either app in two clicks, with no typing; all current tests stay green; new tests for the chip send path and the app switcher.

## 2026-11-29: Africa's Talking webhook routes (new small spec: `at-webhooks`; after the Blackout Line swap, before or with `handset-polish`)
Owner approved using the Africa's Talking **sandbox** (username `sandbox`; the owner puts the sandbox key in `.env` themselves). The kit already has `SmsAdapter` (uses the sandbox URL when the username is `sandbox`), `UssdAdapter` and `verifyWebhookSecret`. The deployed handler only serves the web channel. Please write a short spec and build:
1. Routes on the existing pure handler: `POST /hook/sms/:appId` and `POST /hook/ussd/:appId`, authenticated by the secret in the query string (`WEBHOOK_SECRET`, constant-time compare, as `tech.md` says), payloads validated with zod, an unknown app gives a short 404, no secret in logs.
2. SMS: parse with `SmsAdapter.parseWebhook`, run the app's processor, send replies with the adapter's `send`. USSD: parse with `UssdAdapter`, reply in the AT `CON ...` / `END ...` format via `formatResponse`. Each app is reachable with its own codes (`*384#` for Oja Ghost, `*385#` for Blackout Line, placeholders until registered).
3. Blackout Line's `deps.sms` must be a real `SmsAdapter` in this wiring (family invitations and check-ins), and a recording adapter in the handset.
4. Everything stays testable without the network: tests use a fake `fetch`; nothing calls Africa's Talking in tests.
5. Add the new variables to `.env.example` (names only). `infra/lambda.ts` is Claude Code's and will pass the secret through; Kiro does not edit `infra/`.
6. Safety: the sandbox only reaches AT's simulator, so no real phone is messaged. Keep rate limits and the rule that Oja Ghost reminders go only to the trader.
Acceptance: curl-style tests for both routes (good secret, bad secret, wrong app, bad payload); a short README section on how to point the AT sandbox callback at the deployed URL.

## 2026-11-29: Silent reply when the inbound rate limit is hit (spec: phantom-handset, include in `handset-polish`)
Sending about 9 messages in one second to a handset app returns an empty `messages` array: the kit's inbound rate limit drops the reply silently. On the web channel this looks broken to a judge who taps a chip twice. Please make the handset show a short, clear line when a message is rate limited (for example "Too many messages. Wait a few seconds and try again.") without weakening the limit on SMS and USSD, where silence protects people from SMS cost abuse. If a kit change is needed, propose it as an amendment first.

## 2026-11-29: Demo debt book is only seeded for the built-in number (spec: oja-ghost, seed.ts; include in `handset-polish`)
With per-visitor fake numbers, a live visitor asking "how much does bola owe" gets "bola is not in your book yet", because the sample debt book belongs to the built-in number `+2340000005678`. Prices are shared and fine. In demo mode, please seed the sample debt book (Bola and the other sample debtors, labelled as demo) for each phone number on first use, keyed by that number, and make sure DELETE removes it. Keep the existing scripted replays working. Add a test: two different numbers each get their own sample book, and one number's change does not affect the other.

## 2026-11-29: Oja Ghost test still titled "regression" (spec: oja-ghost; include in the next Oja Ghost batch)
`apps/oja-ghost/test/money.pbt.test.ts` line 80 is titled `regression: dotted capital I is idempotent`, but its comment (correctly) says it was found by reasoning, not by fast-check. Per the new rule in `.kiro/steering/tech.md` ("Name tests honestly"), rename the title to an "edge case" and keep the comment. Same check for the two "Reasoning-based example" tests in `ledger.pbt.test.ts` and `prices.pbt.test.ts`.

## 2026-11-30: First USSD dial shows "did not get that" instead of the menu (spec: at-webhooks, `phantom-handset/server/hooks.ts`)
Found by Claude Code on the live Lambda. A real Africa's Talking USSD session starts with an empty `text`. `POST /hook/ussd/oja-ghost?secret=...` with `sessionId=a&phoneNumber=%2B2348012345678&text=&serviceCode=%2A384%23` replies `CON Sorry, I did not get that. Send HELP...` and Blackout Line replies the same way. It should open the app's main menu, like "Dial *384#" does in the handset (which sends `MENU` on the ussd channel). Please: when the parsed USSD text is empty, hand the processor `MENU`; keep every other path unchanged (AT also sends `1*2` style chained text for later screens, check that this still maps to the last choice as the kit's adapter does). Add tests: an empty first request returns a `CON` menu for each app, with the fake fetch and no network. Do not edit `kit/` or `infra/`. Update `.kiro/specs/at-webhooks/tasks.md` with a one-line note.

## 2026-12-01: Custom agent files have invalid YAML front matter (`.kiro/agents/*.md`)
GitHub shows "Error in user YAML: mapping values are not allowed in this context at line 2 column 192" on `spec-auditor.md`, and `ussd-menu-designer.md` has the same cause. In both files the `description:` value is an unquoted plain scalar that contains ": " ("Read-only: it reports..." / "Read-only: it designs..."), which breaks YAML. Please quote the whole `description` value in both files (or reword to remove the colon), then check that the front matter parses (for example with a one-line YAML parse) and that Kiro still lists both agents. Change nothing else in the agents. Add a one-line note to `.kiro/specs/` or `docs/kiro-log.md` is not needed; the spec-change hook does not cover agents.
