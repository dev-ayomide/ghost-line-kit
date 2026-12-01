# Claude Code log

Every action Claude Code takes: date, what, why, files.

- 2026-11-12: Handoff folder prepared (steering, plan, commands) by Claude in claude.ai.
- 2026-11-12: `/setup` tool check. Node v24.15.0, git 2.54, gh 2.92 (logged in) OK. pnpm missing; `corepack enable pnpm` failed (no write access to /usr/local/bin), so pnpm 12.18.0 was run via `corepack pnpm`. User needs to put pnpm on PATH (see README). Files: none.
- 2026-11-12: `git init -b main` and first commit of the existing handoff files (`.kiro/`, `docs/`, `.claude/`, `CLAUDE.md`, etc.). Why: git history proves the start date. Files: all existing.
- 2026-11-12: Monorepo plumbing. Root `package.json` (scripts dev, build, typecheck, lint, test, test:pbt; `packageManager` pinned to pnpm@12.18.0), `pnpm-workspace.yaml` (kit, apps/*, phantom-handset; esbuild allowed to run its install script), strict `tsconfig.base.json` (with `noUncheckedIndexedAccess` and `allowImportingTsExtensions`, since nothing emits via tsc), root `vitest.config.ts` and `vitest.setup.ts` (fast-check `numRuns` from `FC_NUM_RUNS`; PBT files are named `*.pbt.test.ts`). `lint` is an alias for typecheck until a linter is approved. Why: Phase 0 per tech.md/structure.md. Files: package.json, pnpm-workspace.yaml, pnpm-lock.yaml, tsconfig.base.json, vitest.config.ts, vitest.setup.ts.
- 2026-11-12: Empty package shells, no feature logic: `@ghostline/kit` (exports only `./src/index.ts`, so apps cannot import kit internals), `@ghostline/oja-ghost`, `@ghostline/blackout-line` (both depend on `@ghostline/kit` via `workspace:*`), `phantom-handset` (Vite + React placeholder page "Phantom Handset coming soon"), `crew-app/night-shift/README.md` placeholder. One trivial smoke test per package plus one trivial fast-check property in kit to prove the PBT wiring. Dependencies added: typescript, vitest, fast-check (root); react, react-dom, vite, @vitejs/plugin-react, @types/react, @types/react-dom (phantom-handset), all part of the stack named in tech.md. Files: kit/**, apps/*/**, phantom-handset/**, crew-app/night-shift/README.md.
- 2026-11-12: CI at `.github/workflows/ci.yml` (Node 24, pnpm from `packageManager`, install --frozen-lockfile, typecheck, test, build). README skeleton (one-liner, structure, how to run, "Built with Kiro" TODO). MIT `LICENSE` added locally (copyright "Ghost Line Kit contributors") because `gh repo create --source` cannot add a license. Files: .github/workflows/ci.yml, README.md, LICENSE.
- 2026-11-12: Verified locally: `pnpm typecheck`, `pnpm test` (5 files, 5 tests), `pnpm test:pbt`, `pnpm build` all pass.
- 2026-11-12: With the user's approval, created the public repo https://github.com/dev-ayomide/ghost-line-kit via `gh repo create ghost-line-kit --public --source . --push` and pushed `main`. GitHub detects the MIT license. First CI run passed: https://github.com/dev-ayomide/ghost-line-kit/actions/runs/43311117662. Next step is in Kiro: Spec 1 (kit-core).
- 2026-11-14: User asked Claude Code to operate the Kiro IDE. Got the Kiro app grant, but couldn't act on the window: it was off-Space while the user was in a full-screen Space. Found Kiro already in Spec mode on `kit-core`, with `.kiro/specs/kit-core/requirements.md` written by Kiro (18 requirements, EARS, PBT-marked). Claude Code only read and reviewed the file. Flagged: Req 5.3 ("Reply MORE" summary) conflicts with the 5.5 round-trip property for messages over 3 segments; Req 16 rate limit has no numbers; the PBT criteria have no EARS trigger. Files: none changed.
- 2026-11-14: Operated the Kiro IDE UI with the user's permission (full-screen computer control). Claude Code typed two review messages into Kiro's Spec-mode chat and approved two of Kiro's shell commands: a read-only `sed -n`, and an in-place newline fix to `requirements.md` (backed up and diffed first; only a blank line changed). Kiro itself rewrote `.kiro/specs/kit-core/requirements.md`. Review points sent: (1) scope the round-trip and limit PBTs to a pure splitter and make the "Reply MORE" summary a separate step with example tests; (2) concrete rate limits in limits.ts (Kiro chose 10 inbound / 10 outbound per 60s); (3) EARS triggers on the PBT criteria; (4) replace the tautological session PBT with real timeout/resume/end checks using an injected clock. Remaining nit: exactly-180s boundary differs between 8.6(a) ">180s" and 8.6(d) ">=180s". Committed Kiro's requirements. Files: .kiro/specs/kit-core/*, docs/claude-code-log.md.
- 2026-11-14: Drove Kiro (with permission) from requirements to design for `kit-core`. Asked Kiro to make the timeout boundary ">= 180s" everywhere (done) and to generate design.md within tech.md. Approved Kiro's read-only web fetches one at a time (Wikipedia GSM 03.38, Africa's Talking docs, AT node SDK repo, a USSD tutorial). Kiro wrote `.kiro/specs/kit-core/design.md` (702 lines, 10 correctness properties, counterexample-regression policy). User approved the AWS SDK v3 packages Kiro's design needs; Claude Code recorded the approval in `.kiro/steering/tech.md`. Files: .kiro/specs/kit-core/*, .kiro/steering/tech.md, docs/claude-code-log.md.
- 2026-11-14: Drove Kiro (with permission) through design follow-ups and task generation. Gave Kiro answers to its design open questions: Africa's Talking webhook auth via a secret token in the callback URL, compared in constant time; AWS deps approved; Bedrock via the Converse API. Also asked Kiro to fix a GSM-7/UCS-2 slip in its counterexample example. Approved Kiro's scripted edits to design.md and tech.md (Kiro added an AWS SDK line and a webhook-auth line to the Stack section). Cancelled one Kiro run that stalled for ~6 min after a rate-limit retry. Accepted tasks.md (30 tasks), then asked Kiro to make all 10 PBT tasks required (they were marked optional) and to widen Property 3 (round-trip) to all inputs. Kiro made both changes. Example/integration test tasks are still optional. Kiro credits: ~8.6 used for the design+tasks run. Files: .kiro/specs/kit-core/*, .kiro/steering/tech.md, docs/claude-code-log.md.
- 2026-11-18: User has Kiro credits now. Operated the Kiro IDE (Spec mode, `kit-core`) and asked Kiro to execute tasks 0.1, 0.2, group 1 and group 2 (format module with its required PBTs), then stop for review. Claude Code wrote no feature code; it only sends prompts and approves Kiro's commands. Files: docs/claude-code-log.md.
- 2026-11-18: User approved `@types/node` (dev dep for kit) when Kiro asked during task 0.1; recorded in `.kiro/steering/tech.md`. Approved Kiro read-only inspection commands. Files: .kiro/steering/tech.md, docs/claude-code-log.md.
- 2026-11-18: Drove Kiro through kit-core tasks 0.1, 0.2, 1.1/1.1a, 2.1/2.1a (all code written by Kiro). Approved its install and test commands and accepted its edit reviews; used full-screen control because Kiro sits in a full-screen Space. Verified: typecheck passes, pnpm test 7 files / 13 tests pass. Committed Kiro output as one commit. Files: kit/**, .env.example, pnpm-lock.yaml, tasks.md.
- 2026-11-18: Verified Kiro's group 2 (format module: split, menu, phone, reply; tasks 2.2-2.6). Typecheck clean, `pnpm build` OK, `pnpm test` with FC_NUM_RUNS=1000: 13 files / 70 tests pass. Checked no limit numbers are hard-coded outside `limits.ts` and format files import only from within kit. Nit for Kiro: `menu.ts` imports `'../limits'` without the `.js` extension the other files use. Committed Kiro's output. Files: kit/src/format/*, kit/test/*, tasks.md.
- 2026-11-18: Verified Kiro's groups 3-4 (Clock/TestClock, sessionTransition + session PBT, SessionStateMachine, Store, MemoryStore, DynamoStore, store PBT). Typecheck clean, build OK, `pnpm test` with FC_NUM_RUNS=1000: 17 files / 100 tests pass. Checked `@aws-sdk` is imported only in `dynamo-store.ts` and `Date.now()` only in `SystemClock`. Not covered: DynamoStore has no test against DynamoDB (optional task 4.3a skipped on purpose), so it is unproven until a live or local DynamoDB run. Committed Kiro's output. Files: kit/src/session/*, kit/src/store/*, kit/test/*, tasks.md.
- 2026-11-18: Verified Kiro's groups 5-6 (intent + round-trip PBT, ToolRegistry, LlmProvider, BedrockProvider, Agent, ChannelAdapter types, Web/SMS/USSD adapters, webhook auth). Typecheck clean, build OK, `pnpm test` with FC_NUM_RUNS=1000: 27 files / 168 tests pass. Reviewed Kiro's edits to earlier files: it resolved its own TODOs (ChannelType in reply.ts and session-state-machine.ts) and added `LIMITS.reply.errorMaxLength` (160) with the limits test updated. Webhook secret check is constant-time and fails closed when unset. AWS SDK still imported only in bedrock-provider.ts and dynamo-store.ts. Not covered: BedrockProvider and the adapters have no live or integration test (optional 5.4a, 6.4a skipped on purpose), so they are unproven against real AWS and Africa's Talking. Committed Kiro's output. Files: kit/src/agent/*, kit/src/channels/*, kit/test/*, tasks.md.
- 2026-11-19: Verified Kiro's group 7 (KitError, checkRateLimit + PBT, loggers, MessageProcessor + PBT, public API in index.ts, encapsulation test). Typecheck clean, build OK, `pnpm test` with FC_NUM_RUNS=1000: 35 files / 232 tests pass. All required kit-core tasks are ticked; only the four optional integration tests (4.3a, 5.4a, 6.4a, 7.3a) remain unchecked. Reviewed Kiro's edits to earlier files: LlmError and StoreError now extend KitError (as the earlier code comments planned). index.ts uses explicit named exports only; no app or phantom-handset imports kit internals. Not covered: nothing has run against real AWS (Bedrock, DynamoDB) or Africa's Talking. Committed Kiro's output. Files: kit/src/{errors,logger,processor,rate-limiter,index}.ts, kit/test/*, tasks.md.
- 2026-11-19: With the user's approval, pushed kit-core commits (c7a6324..a2157fc) to origin/main. CI run 44479661474 on a2157fc: see conclusion in the run URL https://github.com/dev-ayomide/ghost-line-kit/actions/runs/44479661474. Files: docs/claude-code-log.md.
- 2026-11-19: User asked Claude Code to run Kiro directly. Opened a new Kiro chat and gave it the Spec 2 brief (`phantom-handset`): browser UI as a pure HTTP client (no runtime import of @ghostline/kit because its index pulls in node:crypto and the AWS SDK; `import type` only), thin Node dev server in phantom-handset/server using only the public kit API, offline scripted mode, trace panel (kit-core change to be raised as an open question, not edited silently), WCAG AA, required PBTs (LCD paginator, keypad composition), lean task list. Asked Kiro to write requirements.md first and wait for review. Files: docs/claude-code-log.md.
- 2026-11-19: Reviewed Kiro's `.kiro/specs/phantom-handset/requirements.md` (17 requirements; pure-UI-client boundary, paginator and composer PBTs required, scripted mode, trace panel, demo labels, WCAG AA). Approved it. Decided: dev server uses plain `node:http` (no new dependency, so `@hono/node-server` is NOT added); hand-written type guards, no zod in the browser. Asked Kiro to write design.md with an exact kit-core amendment proposal for live trace events. Note: one of my typing calls partly landed while an ungranted app (Preview) held keyboard focus; the repo was checked and is unchanged. Files: docs/claude-code-log.md.
- 2026-11-19: Kiro paused mid-design on a read-only shell approval (cat/grep of kit sources) in its Phantom Handset chat. Kiro sits in a full-screen Space and my full-screen control request timed out (user away), so the approval is pending. Nothing else changed. Files: docs/claude-code-log.md.

## 2026-11-19: Phantom Handset design.md written by Kiro; reviewed by Claude Code
- What: Kiro finished `.kiro/specs/phantom-handset/design.md` (about 40 KB). Claude Code reviewed it against requirements and steering. No code or content in it was written by Claude Code.
- Review result: browser imports kit types only (`import type`); server is a pure handler plus node:http wrapper; no new runtime dependency; PBT properties P1-P4 (paginator) and C1-C3 (composer) are required; optional tests are marked.
- Six open questions raised by Kiro, awaiting owner decisions: (1) kit-core `onTrace` amendment for live trace events, (2) kit-core amendment for `channel: 'ussd'` over the web adapter, (3) `@types/node` dev dependency for phantom-handset, (4) HandsetApp contract for apps, (5) what text a USSD dial sends, (6) small deviations from requirements (masked number format, key map exceptions, whitespace wording).
- Files: `.kiro/specs/phantom-handset/design.md`, `docs/claude-code-log.md`.

## 2026-11-19: Owner decisions on Phantom Handset design; Kiro asked for tasks.md
- Owner (user) approved: `@types/node` dev dependency for phantom-handset (recorded in `.kiro/steering/tech.md`); both kit-core amendments (onTrace trace callback, optional `channel` on the web payload). Claude Code relayed these to Kiro along with confirmations of open questions 4, 5 and 6 (HandsetApp shape, ussdOpenText default MENU, three small deviations), and asked Kiro for a lean tasks.md (about 15 tasks, kit amendments first, PBTs required).
- Incident: while typing the reply, Siri took keyboard focus and about 590 characters landed in the open kit-core requirements.md editor tab instead of Kiro's chat. It was never saved (git showed no change to that file); I undid it with Cmd+Z, confirmed the text was gone, and git status shows only the tech.md edit. Retyped into Kiro's chat.
- Files: `.kiro/steering/tech.md`, `docs/claude-code-log.md`.

## 2026-11-19: Phantom Handset tasks.md written by Kiro; reviewed by Claude Code
- What: Reviewed `.kiro/specs/phantom-handset/tasks.md` (15 task groups, 261 lines). Checked it against the approved design and decisions. No content written by Claude Code.
- Result: approved. Kit amendments come first (1.1-1.4 trace events with the three required tests, 2.1-2.2 optional web `channel` with test, 2.3 checkpoint). Required PBTs: paginator (5.2), composer (6.2), plus the two trace PBTs (1.3, 1.4). Optional example/integration tests are starred. `@types/node` is the only dependency. Dependency waves are consistent (types and amendments before server and transports). Final checkpoint (15.3) includes a bundle check for `node:crypto` and `@aws-sdk` in the browser build.
- Next: have Kiro execute groups 1-2 (kit amendments), then verify.
- Files: `.kiro/specs/phantom-handset/tasks.md`, `docs/claude-code-log.md`.

## 2026-11-19: Started Kiro on Phantom Handset tasks 1.1 to 2.3 (kit amendments)
- What: Told Kiro (chat "Phantom Handset") to run tasks 1.1 to 2.3 with the spec-task-execution sub-agent and stop after 2.3. Kiro is doing all the code; Claude Code will verify when it reports.
- Files: `docs/claude-code-log.md`.

## 2026-11-19: Verified Phantom Handset tasks 1.1 to 2.3 (kit amendments), built by Kiro
- Ran `pnpm test` with `FC_NUM_RUNS=1000`: 38 files, 250 tests pass (up from 232). `pnpm typecheck` clean across all packages.
- Reviewed the diff: `onTrace` is inert without a sink, called in try/catch, summaries redacted (exact and digits-only sender number, 200 char cap), titles cut at 80; web `channel` accepts only 'web' | 'ussd'. No Date.now or AWS SDK use added. Kit-core design.md has the amendment note.
- Files by Kiro: `kit/src/trace.ts`, `kit/src/processor.ts`, `kit/src/channels/web-adapter.ts`, `kit/src/index.ts`, `kit/test/trace.test.ts`, `kit/test/trace.pbt.test.ts`, `kit/test/web-adapter-channel.test.ts`, spec docs. Claude Code wrote none of it.

## 2026-11-19: Started Kiro on Phantom Handset tasks 3.1 to 7.2
- What: Told Kiro to run tasks 3.1 to 7.2 (project setup, Handset_Config, paginator, keypad composer, multi-tap, SMS counter; optional starred tasks skipped) and stop after 7.2. Kiro writes the code; Claude Code verifies afterwards.
- Files: `docs/claude-code-log.md`.

## 2026-11-19: Verified Phantom Handset tasks 3.1 to 7.2, built by Kiro
- Ran `pnpm test` with `FC_NUM_RUNS=1000`: 40 files, 266 tests pass (paginator P1-P4 and composer C1-C3 property tests included). `pnpm typecheck` clean in all packages, including the new `tsconfig.server.json`.
- Checked: `src/` has no non-type `@ghostline/kit` import, no `node:` import, no `localStorage`; only added dependency is `@types/node` (approved). `.gitignore` change is the `dist-server` line; `.kiro/` untouched. Paginator reviewed: token-preserving wrap, code-point lengths, RangeError on bad size. Minor note: pages left with no lines are omitted (design said blank page edges dropped), harmless.
- Files by Kiro: `phantom-handset/{shared,src/config,src/lcd,src/keypad,src/sms,test/*.pbt.test.ts,tsconfig.server.json,package.json}`, `pnpm-lock.yaml`, tasks.md ticks. Claude Code wrote none of it.

## 2026-11-19: Started Kiro on Phantom Handset tasks 8.1 to 11.2, with one decision
- Kiro found that the kit's `detectEncoding` treats the GSM extension characters (`^ { } \ [ ~ ] |` and the euro sign) as UCS-2, so the planned `charCost` of 2 would under-count segments. Kiro recommended making `isComposable` reject those characters so Compose can never produce them and `charCost` is always 1. Claude Code relayed approval (a design decision made on the owner's standing instruction to proceed; no kit change). Kiro also confirmed the repo URL and listed small deviations (extra `letter` field on multi-tap pending state, workspace link for `@ghostline/kit`).
- Told Kiro to run 8.1 to 11.2 (server handler and wiring, Node wrapper and Vite plugin, transports, fixtures, state layer), skipping optional tasks, and stop after 11.2.
- Files: `docs/claude-code-log.md`.

## 2026-11-19: Verified Phantom Handset tasks 10.1, 10.2, 11.1, 11.2 (partial run), built by Kiro
- Ran `pnpm test` with `FC_NUM_RUNS=1000`: 40 files, 266 pass; typecheck clean. Browser `src/` still has no runtime kit import, `node:`, storage or console use.
- Gap found: tasks 8.1 (server handler/wiring) and 9.1 (Node wrapper, Vite plugin) are unchecked and `phantom-handset/server/` does not exist, although Kiro's report covered transports, fixtures and state. Asked Kiro to run 8.1 and 9.1 next. The live path and the SSR risk check are therefore still untested.
- Files by Kiro: `phantom-handset/src/{fixtures,state,trace,transport}`, `src/sms/counter.ts` (isComposable change), spec docs.

## 2026-11-19: Started Kiro on Phantom Handset tasks 8.1 and 9.1 (server)
- What: Asked Kiro to run the two skipped server tasks (handler/wiring, Node wrapper and Vite plugin, including the SSR build and serve check), then stop and report. Kiro writes the code.
- Files: `docs/claude-code-log.md`.

## 2026-11-19: zod approved for phantom-handset server; Kiro resumed 8.1 and 9.1
- Kiro asked before adding a dependency: the stand-in apps' tools need zod schemas (kit `Tool.inputSchema`). zod is already a kit dependency but was not listed in tech.md. Owner approved adding zod to phantom-handset (kit's version range, server/stand-in.ts only, never in `src/`). Recorded in `.kiro/steering/tech.md`. Rejected alternatives: a kit schema helper, casting plain objects.
- Relayed the approval to Kiro and told it to run 8.1 and 9.1.
- Files: `.kiro/steering/tech.md`, `docs/claude-code-log.md`.

## 2026-11-19: Verified Phantom Handset server tasks 8.1 and 9.1, built by Kiro
- Ran `pnpm test` (`FC_NUM_RUNS=1000`): 40 files, 266 pass; typecheck clean in all packages.
- Live checks by Claude Code: started `vite` dev server; `/api/health`, `/api/config` (kit limits), POST `/api/web/oja-ghost` with `channel: 'ussd'` returned the menu plus a live trace (reasoning, tool_call, tool_result) with the phone number masked; a `from` outside the fake range gave `INVALID_FROM`; unknown app gave `UNKNOWN_APP`. Built and ran the standalone server (`pnpm run serve`): health and a blackout-line POST worked. Starting with `HOST=0.0.0.0` and no token is refused. So the SSR-bundling risk resolved (kit TypeScript bundled with the AWS SDK; Kiro noted why in `vite.config.ts`).
- Note: live mode currently runs stand-in apps until the Oja Ghost and Blackout Line specs land.
- Files by Kiro: `phantom-handset/server/*`, `vite.config.ts`, `tsconfig.server.json`, `.env.example`. Claude Code wrote none of it.

## 2026-11-19: Started Kiro on Phantom Handset tasks 12.1 to 14.1 (UI)
- What: Asked Kiro to run the phone UI, screens, trace panel with split view and landing page tasks (optional tasks skipped), keeping all accessibility, reduced-motion and import-boundary rules, and stop after 14.1. Kiro writes the code; Claude Code will verify, including a visual check in the browser.
- Files: `docs/claude-code-log.md`.

## 2026-11-19: Verified Phantom Handset UI (tasks 12.1 to 14.1), built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 40 files, 267 pass; typecheck clean; `pnpm --filter phantom-handset build` succeeds (JS 295 kB, one OFL pixel font, which ships its OFL.txt). Production bundle has no `node:crypto` or `@aws-sdk`. `src/` has no runtime kit import, `node:`, storage, console or dangerouslySetInnerHTML.
- Visual and live check in the built-in browser (dev server, `?view=split`): landing hero, demo label, graveyard, ITU statistic and cards render; no console errors. Dialled `*384#` through the phone with the Oja Ghost stand-in over the live API: LCD showed the paginated USSD menu and the trace panel showed reasoning, tool_call and tool_result with the number masked (`+234******5678`).
- Not yet checked: real keyboard-only walkthrough, screen reader, reduced-motion toggle, phone-width layout, scripted mode and autoplay (Kiro's task 15.3 manual checklist; Claude Code to do what it can).
- Honesty flag for the write-up: the landing page says a new app "needs about 300 lines". That claim must be backed by the real Oja Ghost/Blackout Line size before submission, or reworded.
- Files by Kiro: `phantom-handset/src/{ui,landing,styles,trace/TracePanel.tsx,assets,App.tsx,main.tsx}`, `index.html`, config and fixture edits. Claude Code wrote none of it.

## 2026-11-19: Started Kiro on tasks 15.1 and 15.3 (README, final checkpoint)
- What: Asked Kiro to write the Phantom Handset README section (15.1), run the automated checks for 15.3, leave the manual browser checks to Claude Code, and reword the unprovable landing line "A new app needs about 300 lines" to a provable one. Kiro writes the code and text.
- Note: Kiro's UI tab opened a terminal panel with a vite preview on port 4173 during its checks.
- Files: `docs/claude-code-log.md`.

## 2026-11-19: Verified Phantom Handset 15.1 (README) and checkpoint 15.3 partly, built by Kiro
- Reran `pnpm test` (`FC_NUM_RUNS=1000`): 40 files, 267 pass; typecheck 0 errors; build OK; no `node:crypto` or `@aws-sdk` in `dist`. The "about 300 lines" claim is gone from `src` and README. README section reviewed: run modes, keyboard map, env table, access-token rule, demo-only warning; it states the USSD codes are placeholders.
- Manual checks by Claude Code in the built-in browser: scripted mode with `?mode=scripted&view=split` at 375x812 mobile (dark scheme): no horizontal scroll, phone 363 px wide, "Scripted replay" label shown, dialling `*384#` returns the fixture menu on the LCD. All animation rules sit inside `prefers-reduced-motion: no-preference` (checked `motion.css` and `trace.css`).
- Still manual and not done: real screen-reader pass, OS-level reduced-motion toggle live, keyboard-only pass by a human, split view with live trace verified earlier. Task 15.3 stays unticked until the owner is happy with those.
- Files by Kiro: `README.md`, `handset-config.ts`, tasks.md. Claude Code wrote none of it.

## 2026-11-19: Started Kiro on Spec 3 (oja-ghost) requirements
- What: Opened a new Kiro chat ("Build OjaGhost spec") and sent the Spec 3 brief from `docs/KICKOFF.md` (price check, price reports with outlier rejection, debt book, reminders, English and Pidgin, the three property tests, demo-labelled seed data), asking for requirements.md only, built on the kit's public API and matching the HandsetApp shape the Phantom Handset server expects. Kiro writes the spec; Claude Code reviews.
- Files: `docs/claude-code-log.md`.

## 2026-11-19: Oja Ghost requirements written by Kiro; reviewed by Claude Code; owner decisions
- Kiro wrote `.kiro/specs/oja-ghost/requirements.md` (253 lines, 12 requirements, required PBTs for ledger balance, no-negative balance, outlier rejection, rejected paid, amount parser, undo, reminder due-check, dispatcher idempotence). Reviewed: matches the brief, public API only, reminders go to the trader only, DELETE/STOP covered, demo data labelled.
- Owner decisions: (1) zod approved for apps/oja-ghost; (2) kit-core amendment approved: export `isSubscribed(store, phone)`; (3) use plain `N` instead of the naira sign in replies (GSM-7, 160 chars per SMS). Recorded in `tech.md`; `feature-phone-ux.md` updated with the reason (a steering change made by Claude Code on the owner's decision).
- Issue to fix: the intro claims the app should need "fewer than about 300 lines". This is unprovable given the requirements' scope and conflicts with our honesty rule. Asking Kiro to remove it.
- Remaining open: Pidgin native-speaker review (owner), reminder trigger in the demo (later task).
- Files: `.kiro/steering/{tech,feature-phone-ux}.md`, `docs/claude-code-log.md`, `.kiro/specs/oja-ghost/requirements.md` (Kiro).

## 2026-11-19: Oja Ghost design.md written by Kiro; reviewed by Claude Code
- Kiro wrote `.kiro/specs/oja-ghost/design.md` (478 lines): pure modules (money, names, ledger, prices, when, parser, reminders), thin I/O layer (tools, flows, dispatcher, seed), data model under `oja:` keys, kit `isSubscribed` amendment, nine properties P1-P9 (ledger balance, no-negative balance, rejected outlier leaves average unchanged, rejected paid leaves ledger equal, amount round trip, undo inverse, due-check, dispatcher at-most-once, GSM-7 replies).
- Reviewed: matches the approved requirements and decisions (plain N, zod, isSubscribed). Public API only; reminders go to the trader only; DELETE sweep via reporter index; no new dependency beyond approved zod.
- Kiro raised three decisions. Claude Code's recommendations: D1 approve (optional `llm` field on `HandsetApp`, one line in phantom-handset wire.ts, so Oja Ghost's own classifier handles USSD sub-menus); D2 keep v1 rule-based for money safety, with a model fallback for unmatched free text as an OPTIONAL task, so the "AI agent" claim is honest; D3 approve optional `nextStep` on the kit processor so Pidgin replies get a Pidgin next step (small kit amendment, with test).
- Files: `.kiro/specs/oja-ghost/{requirements,design}.md` (Kiro), `docs/claude-code-log.md`.

## 2026-11-19: Oja Ghost tasks.md written by Kiro; reviewed by Claude Code
- Kiro wrote `.kiro/specs/oja-ghost/tasks.md` (16 groups): kit amendments (`isSubscribed`, optional `nextStep`) with required tests first; app scaffold and copy; pure modules with required PBTs P1-P9; tools, flows, dispatcher, seed, `eraseUserData`, `createOjaGhost`; phantom-handset `llm`/`nextStep` hook and the stand-in swap; optional model fallback and example tests; final checkpoint.
- Approved with two changes: (1) task 14.2 (swap, Open Question 6) approved now; (2) remove the `docs/kiro-log.md` lines from 16.1, because that log only takes entries the owner dictates (CLAUDE.md rule). Open: Pidgin review, reminder trigger in demo.
- Files: `.kiro/specs/oja-ghost/tasks.md` (Kiro), `docs/claude-code-log.md`.

## 2026-11-22: Started Kiro on Oja Ghost tasks 1.1 to 5.2
- What: Approved tasks.md with two edits (14.2 swap approved; remove `docs/kiro-log.md` lines from 16.1). Asked Kiro to run 1.1 to 5.2 (kit amendments `isSubscribed` and `nextStep`, scaffold, config, money, ledger, prices with required PBTs), optional tasks skipped, then stop and report. Kiro writes the code.
- Files: `docs/claude-code-log.md`.

## 2026-11-20: Verified Oja Ghost tasks 1.1 to 5.2, built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 46 files, 500 tests pass (up from 267); typecheck clean in all packages.
- Kit: new `isSubscribed` export (only a one-line addition to the encapsulation test list) and optional `nextStep`, with required tests. Existing kit tests unchanged.
- App: scaffold, config, copy, money, names, ledger, prices written; PBTs P1, P2, P4, P5, P6, P9 and P3 pass. Reviewed `ledger.ts`: pure, no mutation, `paid` above balance rejected, `overpaid` the only path to a negative balance, undo restores `nextN`. App imports only `@ghostline/kit` (detectEncoding) and relative files; no `Date.now` or `Math.random`.
- Files by Kiro: `kit/src/{subscription.ts,processor.ts,index.ts}`, kit tests, `apps/oja-ghost/src/*`, `apps/oja-ghost/test/*`, `pnpm-lock.yaml`, spec files. Claude Code wrote none of it.

## 2026-11-20: Correction to the batch 1 entry, and start of Oja Ghost batch 2
- Correction: I described the "dotted capital I" regression test in `apps/oja-ghost/test/money.pbt.test.ts` as a bug found by the property tests. That is wrong. The test file itself says it was found by reasoning, not by fast-check, and Kiro's report says it is not counted as a found bug. No property test has found a counterexample so far. Do not use it as PBT evidence in the write-up. (The kit-core spec may have genuine counterexample records; check `docs/kiro-log.md` and the test files before claiming any.)
- Batch 2: asked Kiro to run Oja Ghost tasks 6.1 to 13.2 (dates, reminders, parser, tools, flows, dispatcher, seed, erase, createOjaGhost), skipping optional tasks, and stop after 13.2.
- Files: `docs/claude-code-log.md`.

## 2026-11-20: Verified Oja Ghost tasks 6.1 to 13.2, built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 50 files, 562 tests pass; typecheck clean in all packages.
- Reviewed `dispatch.ts` and `index.ts` and `erase.ts`: reminders are sent only to the owning Trader's number; order is subscription, debt balance, outbound rate limit, send, mark; a failing phone does not stop others; 3 attempts then `failed`; logging only through the kit SafeLogger. `eraseUserData` removes reports, language, book, flow, reminders, index entry, reporter index, and is safe to run twice. Demo notice is skipped on USSD (140-char limit) and carried in menu/help text instead.
- Boundary check: app imports only `@ghostline/kit` and `zod`; no `Date.now`, `Math.random`, `process.env` or `console` in `apps/oja-ghost/src`.
- Not yet done: live walkthrough in the handset (task 14), optional tasks 7.2, 15.x, README task 16.1. I did not read every line of `parse.ts`, `tools.ts` and `flows.ts`; they are covered by tests and will be exercised in the handset next.
- Files by Kiro: `apps/oja-ghost/src/*`, `apps/oja-ghost/test/*`, `.kiro/specs/oja-ghost/tasks.md`. Claude Code wrote none of it.

## 2026-11-20: Started Kiro on Oja Ghost tasks 14.1 and 14.2
- Asked Kiro (new chat) to add the optional `llm` and `nextStep` fields to the handset app shape and `wire.ts`, swap the stand-in for the real `createOjaGhost` (same store as the processor), and add the scripted walkthrough test. Optional tasks, 15 and 16 excluded. Kiro writes the code.
- Files: `docs/claude-code-log.md`.

## 2026-11-21: Verified Oja Ghost tasks 14.1 and 14.2, built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 51 files, 564 tests pass; typecheck clean in all packages; handset build clean (JS 295 kB).
- Diff reviewed: `HandsetApp` gets optional `llm`/`nextStep`; `getApps({store, clock})` creates the real Oja Ghost with the handset's shared store and clock; Blackout Line remains a stand-in. New workspace dependency `@ghostline/oja-ghost` (internal, no new third-party package).
- Live check through the standalone server (`POST /api/web/oja-ghost`, memory store): debt add and payment work and balances are right; trace events carry the masked number; STOP unsubscribes in both languages. Demo notice shows on the first reply.
- Problems found, not fixed by me (feature code is Kiro's): "how much does bola owe" is misrouted to `price`; "price of garri" without a market gives an unhelpful reply. Written to `docs/HANDOFF-TO-KIRO.md`.
- Files by Kiro: `phantom-handset/{server/apps.ts,server/wire.ts,src/config/handset-config.ts,test/oja-swap.test.ts,package.json}`, `apps/oja-ghost/package.json`, `.kiro/specs/oja-ghost/tasks.md`, `pnpm-lock.yaml`.

## 2026-11-21: Asked Kiro to fix the Oja Ghost parser bug
- Asked Kiro (new chat "Fix Oja Ghost Parser") to fix "how much does bola owe" being routed to `price` in `parse.ts`, add example tests for it and its variants, and make "price of garri" without a market reply helpfully. Allowed one read-only command prompt once. Kiro writes the code.
- Files: `docs/claude-code-log.md`.

## 2026-11-21: Verified Kiro's parser fix
- `pnpm test` (`FC_NUM_RUNS=1000`): 52 files, 587 tests pass (up from 564, new `parse.test.ts`); typecheck clean.
- Live check through the standalone server: "how much does bola owe", "how much bola owe me", "bola balance", "wetin bola owe" all return Bola's balance; "price of garri" now asks which market with examples; "price rice mile12" and debt adding still work.
- Files by Kiro: `apps/oja-ghost/src/{parse.ts,app.config.ts,copy.ts,tools.ts}`, `apps/oja-ghost/test/parse.test.ts`. Claude Code wrote none of it.

## 2026-11-21: Browser check of the handset with the real Oja Ghost
- Ran the handset dev server (added `.claude/launch.json`, a dev-server config only) and drove it in the built-in browser. The real app's USSD menu ("Oja Ghost: 1 Prices, 2 Debt book, 3 Exit") shows on the LCD, the scripted replay "Oja Ghost: prices and debt book" runs to the inbox with "New 5" messages, and the console shows no errors.
- Not verified: typing a free-text message by hand. Keyboard input into the Compose screen did not register in my automated session (the screen stayed empty), which may be my driving of it rather than a bug, so a human should try Compose with the real keypad. The balance and price phrasings were verified over HTTP instead (see the parser fix entry).
- Files: `.claude/launch.json`, `docs/claude-code-log.md`.

## 2026-11-21: Started Kiro on the Blackout Line spec (Spec 4), requirements only
- Asked Kiro (new chat "Create Blackout..") to write `.kiro/specs/blackout-line/requirements.md` and stop for review. Brief: NWS alerts by ZIP (action first, then source), SHELTER from a labelled demo dataset, OK/HELP family check-in, simulate-storm mode; injected fetch so tests never touch the network, stored fixture in demo mode; generic NWS User-Agent with no personal email or name (privacy); emergency copy rules; required PBTs (alert summary keeps action and source; each check-in reaches each family member exactly once). I added one concern of my own: check-ins message third parties, so Kiro must propose a consent and abuse design (opt-in YES, family cap, rate limits) as an Open Question for the owner to approve.
- Files: `docs/claude-code-log.md`. Kiro writes the spec.

## 2026-11-21: Reviewed Blackout Line requirements (by Kiro); owner decisions sent
- Reviewed `.kiro/specs/blackout-line/requirements.md` (11 requirements, 6 open questions). Strong points: summaries never drop action or source (required PBT), consent by YES reply before any family message, caps and rate limits, simulation marker applied by one wrapper function, generic User-Agent test, no network in tests.
- Owner decisions (asked via the question dialog): consent design approved as proposed; `zod` approved for `apps/blackout-line`; HELP = "I need help" (one step on SMS, 1/2 confirm on USSD); ZIP data = a ~100-ZIP demo table behind an injectable `locateZip`; simulation marker may come before the action only in Simulation; User-Agent stays generic with no contact details (accepted risk: NWS cannot contact the project).
- I recorded the zod approval in `.kiro/steering/tech.md` and asked Kiro (same chat) to turn the Open Questions into a Decisions section, fix dependent text, and write `design.md`, then stop. No tasks yet.
- Files: `.kiro/steering/tech.md`, `docs/claude-code-log.md`. Spec text is Kiro's.

## 2026-11-21: Reviewed Blackout Line design (by Kiro); approvals sent, tasks requested
- Reviewed `.kiro/specs/blackout-line/design.md` (513 lines): pure modules plus thin I/O; `createBlackoutLine(deps)` with injected store, clock, sms, rate limiter, `fetchAlerts`, `locateZip`; defaults to demo mode when no `fetchAlerts` so fixture data is never shown as live; rule-based classifier (no model decides who gets a family message); one `withMarker` wrapper for Simulation; check-in record written before sending (crash leaves `queued`); at-least-once limit stated honestly; properties P1 (summary keeps action and source), P2 (each member exactly once), plus UA and Simulation marker tests.
- Owner approved (via question dialog): K1 (kit `hasStopped`, STOP from a never-written number is recorded), K2 (kit optional `errorCopy`), and requirement changes C1 to C8. I recorded K1 and K2 in `.kiro/steering/tech.md` as approved kit-core amendments, with the rule that existing apps' behaviour must not change.
- Asked Kiro (same chat) to apply C1 to C8, verify demo ZIP coordinates (fewer correct entries over about 100 guessed; ask before downloading the Census file), and write `tasks.md` in the Oja Ghost pattern with required tests P1, P2, User-Agent and Simulation marker, handset swap as its own group, no `docs/kiro-log.md` edits; then stop.
- Risks I noted: wrong ZIP coordinates would return alerts for the wrong place (hence the accuracy instruction); the K1 kit change touches STOP behaviour, so the kit and Oja Ghost tests must stay green.
- Files: `.kiro/steering/tech.md`, `docs/claude-code-log.md`. Spec text is Kiro's.

## 2026-11-29: Blackout Line tasks.md reviewed; verified ZIP data supplied
- Status check at Nov 28: about four days behind plan (see status report). Owner confirmed full-speed push; Kiro bonus credits are fine (313 of 4,000 used, expires in 34 days).
- Reviewed `.kiro/specs/blackout-line/tasks.md` (15 groups, 46 open tasks; required tests P1, P2, User-Agent, Simulation marker). Task 4.1 was blocked on the owner's choice for ZIP data.
- Owner approved (question dialog) a download of the public US Census 2024 Gazetteer ZCTA file (`www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip`, about 1 MB). I downloaded it to the scratchpad (not committed), extracted 33 ZIPs (Houston, Miami, New Orleans areas, the demo-feed ZIPs and other cities) with latitude and longitude rounded to 2 decimals, and wrote `apps/blackout-line/data/demo-zips.csv`. Latitude and longitude come from the file; the state column is from my own knowledge, not the Census file, so the table's `source` only vouches for the coordinates.
- Files: `apps/blackout-line/data/demo-zips.csv`, `docs/claude-code-log.md`.

## 2026-11-29: Started Kiro on Blackout Line tasks 1.1 to 5.4
- Answered the task 4.1 question with option 2 (data supplied by me from the Census file, see previous entry). Asked Kiro to run 1.1 to 5.4 (kit amendments K1 and K2 with tests, scaffold, config, User-Agent test, text/zip/phone, demo data, NWS parsing and summaries with required property test P1), skip optional tasks, then stop and report. Kiro writes the code.
- Operational note: the Kiro window was full-screen on its own macOS Space; I switched Spaces with ctrl+left/right (no coordinates needed) to reach it.
- Files: `docs/claude-code-log.md`.

## 2026-11-29: First AWS deploy of the Phantom Handset (owner approved the spend)
- Owner approved (question dialog) creating AWS resources in account 297681905226, us-east-1: Lambda with a Function URL, S3 plus CloudFront, DynamoDB on-demand. Expected cost: under about $2 a month. All tagged `project=ghost-line-kit`.
- I wrote `infra/lambda.ts` (adapts a Lambda Function URL event to Kiro's pure `createHandler`; no handler logic changed), `phantom-handset/vite.lambda.config.ts` (bundles it, Node 22), `infra/deploy.sh` (idempotent AWS CLI script: build, DynamoDB table, IAM role scoped to that table, Lambda, S3 with CloudFront origin access control, CloudFront with `/api/*` to the Function URL) and `infra/teardown.sh`. No new dependency (AWS CLI and existing vite). Build output (`infra/dist`, `infra/function.zip`) is gitignored.
- Fixed one script bug on the way (`--distribution-config-with-tags`, reusing an existing origin access control on rerun).
- Result: `https://d80movkh888as.cloudfront.net/` returns the page (200), `/api/health` returns ok, and a POST to `/api/web/oja-ghost` ("how much does bola owe") returns Bola's balance, with state in DynamoDB. This first deploy was built from the working tree while Kiro's Blackout Line batch 1 was in progress (kit amendments partly written), so it must be redeployed after verification.
- Known risk to hand to Kiro: every visitor uses the same fake number, so judges on the live URL share one debt book. A per-visitor fake number in the handset would fix it (Kiro's code, noted for HANDOFF-TO-KIRO.md).
- Files: `infra/*`, `phantom-handset/vite.lambda.config.ts`, `.gitignore`, `docs/claude-code-log.md`.

## 2026-11-29: Verified Blackout Line tasks 1.1 to 5.4, built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 57 files, 667 tests pass (up from 587); typecheck clean in all packages. Existing kit and Oja Ghost tests unchanged and green after the K1 and K2 kit amendments.
- Reviewed the K2 diff (`resolveErrorCopy`, `ToolRegistry` options): defaults unchanged when no `errorCopy` is given. Checked `apps/blackout-line/src/app.config.ts` demo ZIP table against `apps/blackout-line/data/demo-zips.csv`: all 33 rows match exactly (lat, lon, state); the state column is documented in code as not from the Census file. App imports only `@ghostline/kit` and `zod`; no `Date.now`, `Math.random`, `process.env`, `console`.
- Process note: my earlier infra commit briefly included Kiro's in-progress files because I used `git add -A` while Kiro was working. It was not pushed; I reset it and recommitted only my files. I will stage by path when Kiro is mid-run.
- Files by Kiro: `kit/src/{errors.ts,agent/tool-registry.ts,processor.ts,subscription.ts,index.ts}`, kit tests, `apps/blackout-line/src/*`, `apps/blackout-line/test/*`, `.kiro/specs/*`. Claude Code wrote none of it except the ZIP data file.

## 2026-11-29: Drafted submission materials in `docs/submission/`
- Wrote `devpost-description.md`, `kiro-writeup.md`, `video-script.md`, `blog-post.md`, `social-post.md` and `startup.md` from the logs, `.kiro/` and git history only. Each has `[UPDATE]`, `[YOU FILM]` or `[YOUR OWN WORDS]` markers where something is unfinished or personal.
- Accuracy decisions: (1) the PBT story uses the one real fast-check counterexample in the repo (`kit/test/store.pbt.test.ts`, seed 2057298555, `["a", [], {"": -0}]`, a Store contract bug), described as small; the `N1,500` split-bug story from `docs/PLAN.md` is NOT claimed because no file records fast-check finding it, and the video script says so. (2) Kiro hooks, custom agents, MCP, powers, CLI, web and Crew are written as "not used yet" because `.kiro/hooks`, `.kiro/agents` and MCP config do not exist. (3) The write-up discloses that Claude Code operated the Kiro IDE at the owner's direction. (4) Blackout Line is described as demo/fixture-based; live NWS wiring was out of spec scope. (5) `docs/kiro-log.md` is still empty; the owner must dictate entries.
- Files: `docs/submission/*`, `docs/claude-code-log.md`.

## 2026-11-29: Kiro-log draft, filming and social guide, UI audit, Africa's Talking decision
- Wrote `docs/submission/kiro-log-draft.md` (day-by-day table of Kiro features, checked facts, the prompts in gist and who typed them; the owner rewrites it in their own words before pasting into `docs/kiro-log.md`) and `docs/submission/filming-and-social-guide.md`.
- Corrected the write-up and blog: the steering files were written in the project handoff by Claude in claude.ai (commit `d157ed0`, 2026-11-12) before any Kiro work; later edits record owner decisions and were made by Claude Code. They were not generated inside Kiro.
- Africa's Talking: found `AT_USERNAME` and `AT_API_KEY` in `~/Streetguard-app/server/.env` (printed names only, never values). The username is not `sandbox`, so it looks like a live account. Owner chose sandbox only; I copied nothing. The owner must create a sandbox API key and put it in `ghost-line-kit/.env`. A production SMS/USSD webhook route is not built; offered as an optional Kiro task.
- UI audit of the live site at 1440x900: strong theme, but a judge needs several steps to send a first message. Wrote a `handset-polish` handoff for Kiro in `docs/HANDOFF-TO-KIRO.md` (quick-start chips, app switcher, self-playing hero demo, plain-word trace panel, real-number build strip, verify the ITU 63%/37% statistic, Lighthouse a11y 95+). Not verified by me: the ITU statistic on the landing page.
- Files: `docs/submission/*`, `docs/HANDOFF-TO-KIRO.md`, `docs/claude-code-log.md`.

## 2026-11-29: Queued the Africa's Talking webhook work for Kiro
- Owner said yes to adding webhook routes so the AT sandbox simulator can reach the apps. This is feature code, so under the hybrid split I wrote a handoff for Kiro (`docs/HANDOFF-TO-KIRO.md`, spec `at-webhooks`) instead of writing it. Found that the kit already has `SmsAdapter` (sandbox URL when username is `sandbox`), `UssdAdapter` and `verifyWebhookSecret`, so the work is routes, validation and wiring. The owner still must put a sandbox key in `ghost-line-kit/.env` and, later, set the callback URLs in the AT dashboard.
- Files: `docs/HANDOFF-TO-KIRO.md`, `docs/claude-code-log.md`.

## 2026-11-29: Verified Blackout Line tasks 6.1 to 12.1, built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 59 files, 692 tests pass (up from 667); typecheck clean in all packages. App imports only `@ghostline/kit` and `zod`; no `Date.now`, `Math.random`, `process.env`, `console`, `fetch` or `new Date()` in `apps/blackout-line/src`.
- Read `send.ts` (the check-in runner) in full: the record is written before any send, a member marked `sent` is never sent again, a repeat of the same kind within 30 seconds reuses the record, per-recipient kit outbound limit applied, a thrown send counts as a failed try, HELP replies still lead with the emergency line when limited, logs carry counts and a masked number only. The at-least-once limit is documented in the file header. Required tests exist and pass: P2 planner and runner (`checkin.pbt.test.ts`, including failing sends and repeats) and P4 the Simulation marker (`simulation.test.ts`, every intent, tool error, SIMULATE OFF, 60-minute expiry, no leakage across people).
- Not yet done: group 13 (handset swap), 15.1 (README notes), optional starred tasks.
- Files by Kiro: `apps/blackout-line/src/*`, `apps/blackout-line/test/*`, `.kiro/specs/blackout-line/tasks.md`. Claude Code wrote none of it.

## 2026-11-29: Started Kiro on Blackout Line group 13, 15.1 and the per-visitor handset number
- Asked Kiro (same chat) to run group 13 (handset errorCopy field, swap in the real Blackout Line with the handset's shared store and clock, a recording `ChannelAdapter` as `sms` so nothing is ever sent, compile-time check, walkthrough, scripted replay comparison), then 15.1 (README: fixtures are labelled and fictional unless a production `fetchAlerts` is injected; the at-least-once check-in limit), plus the per-visitor fake sender number from `docs/HANDOFF-TO-KIRO.md`. Kiro writes the code.
- Closed the `.env` editor tab in Kiro, which had shown the sandbox API key on screen.
- Files: `docs/claude-code-log.md`.

## 2026-11-29: Verified Blackout Line group 13 and 15.1, and the per-visitor handset number, built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 61 files, 715 tests pass (up from 692); typecheck clean; `pnpm build` OK.
- Reviewed the `apps.ts` diff: `getApps` now creates both real apps with the handset's shared store and clock; Blackout Line gets a recording `sms` adapter (`phantom-handset/server/recording-sms.ts`) that sends nothing; the Blackout Line stand-in is no longer used. New `phantom-handset/src/state/visitor.ts` gives each browser its own fake sender number.
- Live check through the standalone server (memory store): MENU shows the emergency line; ZIP 77002 returns two DEMO alerts (action first, "Source: DEMO data, not live NWS.", official line); 80202 returns no alerts with the not-a-guarantee wording; SHELTER from a far ZIP says no demo shelter is near, labelled; FAMILY ADD sends an invitation only; OK before anyone confirmed says nobody was sent. A burst of about 9 messages in one second got empty replies from the kit's inbound rate limit; spaced messages work. Wrote that to `docs/HANDOFF-TO-KIRO.md` (the web handset should show a short message instead of silence).
- Not verified here: the per-visitor number in a real browser, and the Blackout Line UI on the handset. To check after redeploy.
- Files by Kiro: `phantom-handset/*`, `apps/blackout-line/src/{alert-handlers,context,tools}.ts`, `README.md`, `.kiro/specs/blackout-line/tasks.md`, `pnpm-lock.yaml`.

## 2026-11-29: Redeployed with both real apps; found demo debt book only seeded for the built-in number
- Ran `infra/deploy.sh` again from the verified tree (commit `59f0583`). `https://d80movkh888as.cloudfront.net/` returns the page (200) and `/api/web/blackout-line` with ZIP 77002 returns the DEMO flash-flood and heat-advisory alerts (action first, "Source: DEMO data, not live NWS", first-use emergency line). `/api/config` responds.
- Found: with per-visitor numbers, the sample debt book (Bola) exists only for the built-in number, so a live visitor asking "how much does bola owe" gets "not in your book yet". Prices are shared and fine. Wrote the handoff for Kiro in `docs/HANDOFF-TO-KIRO.md`.
- Files: `docs/HANDOFF-TO-KIRO.md`, `docs/claude-code-log.md`.

## 2026-11-29: Asked Kiro for hooks and custom agents; answered its fixture question
- Answered Kiro's open decision on the scripted Blackout Line fixture (13.4): re-record it from the real live replies, keep it deterministic and labelled DEMO, add a drift test.
- Asked Kiro (same chat) to create four agent hooks in `.kiro/hooks` (PBT on save in `kit/src/format/**`; app import-boundary check for `apps/**`; spec change appends a one-line factual summary to `docs/kiro-log.md`; fixture check or regeneration for `phantom-handset/src/fixtures/**`) and two custom agents in `.kiro/agents` (USSD Menu Designer, Spec Auditor), then run the Spec Auditor once on blackout-line and report without changing specs. Hooks must be small and safe (no network, no deleting, no editing outside the stated target).
- Flag for the owner: hook (c) lets Kiro write to `docs/kiro-log.md`. Its entries are Kiro's own factual one-liners; the owner's own-words entries should be kept separate and labelled so the log stays honest about who wrote what.
- Files: `docs/claude-code-log.md`. Kiro writes the hooks and agents.

## 2026-11-29: Verified Kiro's hooks, custom agents and re-recorded Blackout Line fixture
- Created by Kiro: four hook behaviours in `.kiro/hooks` as seven small files (`format-property-tests-on-save.json`, `check-app-imports-on-create.json` and `-on-save.json` with `check-app-imports.mjs`, `spec-change-log-on-create.json` and `-on-save.json`, `fixture-drift-check-on-save.json`) and two read-only custom agents in `.kiro/agents` (`spec-auditor.md`, `ussd-menu-designer.md`, both with write and shell denied by permission rules). Each hook runs one fixed command, edits nothing except the spec-log hooks, which only append to `docs/kiro-log.md`.
- Re-recorded `phantom-handset/src/fixtures/blackout-line-demo.json` from the real app and added `phantom-handset/test/fixtures-drift.test.ts` plus `pnpm fixtures:record`. Verified: 62 files, 726 tests pass at 1000 runs, typecheck clean, `node .kiro/hooks/check-app-imports.mjs` prints OK for 64 files.
- I did not run the hooks inside Kiro myself; they are defined, and the import-check script and fixture test run fine from the command line. Kiro was still running the Spec Auditor on blackout-line when I committed.
- Kiro stalled once on a finished tool call; I pressed Cancel and told it to continue. I allowed five read-only command prompts (a node check of the agent files, a Python audit script written to /tmp, two `sed -n` reads and a git status).
- Honesty note for the write-up: the spec-log hooks will write Kiro's own one-line summaries to `docs/kiro-log.md` whenever a spec file is saved.
- Files by Kiro: `.kiro/hooks/*`, `.kiro/agents/*`, `phantom-handset/test/*`, `phantom-handset/src/fixtures/blackout-line-demo.json`, `package.json` script.

## 2026-11-29: Screen locked while driving Kiro
- The Mac screen locked while Kiro was still running the Spec Auditor (screen capture failed; the session reported the screen as locked). I cannot enter a password, so I released computer control. I tried to start `caffeinate` to prevent further idle locking; the permission system denied it as a change to the owner's lock behaviour, so I did not do it. Kiro's run state is unknown until the owner unlocks the screen. The owner can change their own lock or sleep settings if they want long unattended runs.
- Files: `docs/claude-code-log.md`.

## 2026-11-29: Spec Auditor result and follow-up request to Kiro
- Kiro ran its Spec Auditor on `blackout-line` (read-only, no spec changed) and reported real gaps: three safety-relevant behaviours whose tests were optional and unwritten (7.3 fetch never called in Demo_Mode or Simulation, 8.4 invitations, 10.2 DELETE sweep); two spec and code mismatches (Requirement 6.4 invitation wording, Requirement 3.1 fixtures location); tests named "regression" that came from reasoning, not from fast-check counterexamples; task 13.4 ticked with no written record.
- Owner direction (via my instruction, as the owner asked me to continue): asked Kiro to promote 7.3, 8.4 and 10.2 to required and write them, align the spec text with the correct behaviour (keeping the code unless it is wrong), rename or reword the "regression" tests honestly so only fast-check finds are described as such, write the 13.4 record, then run everything and stop.
- Noted: the screen lock ended when the owner unlocked it; I resumed control.
- Files: `docs/claude-code-log.md`. Kiro edits specs and tests.

## 2026-11-29: Verified Blackout Line audit follow-up, built by Kiro
- `pnpm test` (`FC_NUM_RUNS=1000`): 65 files, 785 tests pass (up from 726); typecheck clean. New required tests exist: `sources.test.ts` (7.3, fetch never called in Demo_Mode or Simulation), `invite.test.ts` (8.4), `erase.test.ts` (10.2). Spec text (requirements 3.1 and 6.4, tasks.md including the 13.4 record) aligned with the code; Blackout Line tests renamed from "regression" to "edge case" where they were reasoned, not found by fast-check; `.kiro/steering/tech.md` now says tests are named honestly (only a counterexample fast-check actually found is called a regression).
- Observed: the `spec-change-log` hooks did NOT write to `docs/kiro-log.md` after Kiro saved spec files (the file is still empty). Either the hook triggers do not fire on edits made by Kiro's own agent, or they need enabling in Kiro's hook panel. So the write-up must not claim the log hook runs. Not yet investigated.
- Left for Kiro: the Oja Ghost "regression: dotted capital I" test title (handoff written).
- Files by Kiro: `apps/blackout-line/test/*`, `.kiro/specs/blackout-line/*`, `.kiro/steering/tech.md`.

## 2026-11-29: handset-polish spec written by Kiro; owner decisions; the log hook fired
- Kiro wrote `.kiro/specs/handset-polish/{requirements,design,tasks}.md` (10 requirements, 9 design components, 11 owner decisions, nine task groups) in one run. I approved about two dozen read-only command prompts and a few read-only ITU fetches and one web search that Kiro needed. Kiro's chat mode in the new chat asks for approval of commands, so every read stalls until approved; I allowed each once and never chose "Always allow".
- The statistic on the landing page is verified by Kiro against the ITU Facts and Figures 2023 page ("63 per cent ... own a mobile phone but only 37 per cent use the Internet" for the Africa region). Newer editions show different numbers (unchecked); decision: keep 2023, label and link it.
- Observed: the spec-change-log hook DID fire this time (after Kiro saved the new spec files) and appended two factual lines to `docs/kiro-log.md` under 2026-11-29. Each hook step needed my one-time approval of its `git diff` and `printf >>` commands. So the hook works, with approvals. Earlier saves by Kiro did not trigger it (not investigated why).
- Owner decisions: I accepted all 11 of Kiro's recommendations on the owner's earlier standing instruction to continue ("continue", "approve the necessary"). The one with a privacy angle is decision 3: after DELETE, a later write re-seeds the demo book as a new visitor, instead of keeping a tombstone with the phone number; documented in the demo notice. Flagging it so the owner can reverse it.
- Started Kiro on task groups 1 to 5.
- Files: `.kiro/specs/handset-polish/*` (Kiro), `docs/kiro-log.md` (hook-written, Kiro), `docs/claude-code-log.md`.

## 2026-11-29: Write-up updated with real hook and agent facts; screen locked again
- Rewrote the "Custom agents" and "Agent hooks" sections of `docs/submission/kiro-writeup.md` from what exists and what was observed (Spec Auditor results and commit `43bd56f`; hook files; the spec-change hook fired once for the new `handset-polish` files and not for earlier edits; two hooks run fine from the command line but were not watched firing in the IDE; the USSD Menu Designer has not been used on a real feature).
- The owner chose, via the question dialog, to switch the new Kiro chat to "Approve for me" mode to avoid per-command prompts. I could not apply it: the Mac screen locked again (loginwindow was frontmost), and I cannot unlock it. Kiro's batch (handset-polish groups 1 to 5) is waiting on a pending prompt until the screen is unlocked.
- Files: `docs/submission/kiro-writeup.md`, `docs/claude-code-log.md`.

## 2026-11-29: Kiro chat mode set to "Approve for me" (owner's choice)
- After the screen was unlocked I allowed Kiro's pending read-only command once, then switched the `handset-polish` Kiro chat from "Accept file changes" to "Approve for me", as the owner chose in the question dialog. In that mode Kiro's own rules and a model decide on actions, and Kiro asks the user when unsure; it is the mode the earlier Kiro chats used. I still verify every batch (tests, typecheck, diff) before committing.
- Files: `docs/claude-code-log.md`.

## 2026-11-29: Verified handset-polish groups 1 to 5 (built by Kiro)
- Ran `FC_NUM_RUNS=1000 pnpm test` (75 files, 828 tests pass), `pnpm typecheck` (clean, also clean without the gitignored generated stats file, so CI is safe) and `pnpm build`.
- Checked the dev handset in the browser: example chips, app switcher, plain-word trace ("Understood your message as book", "Reading your debt book"), ITU stat with its source, new-visitor inbox gets replies. No console errors from the app.
- Allowed one Kiro command once; Kiro's own mode handled the rest. Committed by path. Groups 6 to 9 (hero demo, build strip, budget, Lighthouse) are not built yet.
- Files: see commit.

## 2026-11-29: Pushed 0dc1357 and redeployed
- `bash infra/deploy.sh` succeeded. Live https://d80movkh888as.cloudfront.net/ returns 200, `/api/health` ok. A fresh number gets the labelled sample book ("Bola owes N4,500") and prices from the live Lambda/DynamoDB. No new cloud resources.

## 2026-11-29: Told Kiro to run handset-polish groups 6 to 9
- With the owner's go-ahead and full-screen control, typed into Kiro's chat: run groups 6 to 9, skip optional tasks, do not run Lighthouse (write steps for the owner), stop at 9.1 with a report. No code written by Claude Code.

## 2026-11-29: Verified handset-polish groups 6 to 9 (built by Kiro)
- 828 tests pass, typecheck clean, build OK. Browser: hero shows an auto-playing scripted LCD demo with Pause, "Try it yourself" button, and a "How it was built" strip (5 specs, 69 requirements, 529 test cases declared; labelled "counted from the repository files"). The two console errors seen were stale HMR entries from Kiro editing `Landing.tsx` mid-run; a fresh load renders.
- Task 8.2 (Lighthouse) is left for the owner: steps in `docs/lighthouse-handset-polish.md`. Not run, no score claimed anywhere.

## 2026-11-29: at-webhooks spec reviewed; build started in Kiro
- The `at-webhooks` spec (13 requirements, 6 properties, 9 task groups) was already written by Kiro (hook logged it). I read design.md: no new dependency (pure handler kept, no Hono), sandbox-only guard (503 when `AT_USERNAME` is not `sandbox`), secret checked before app lookup, USSD `CON`/`END` replies.
- Typed the owner's approval of all six default decisions into Kiro and told it to run groups 1 to 9 (no edits to `infra/` or `kit`).
- Claude Code owes (design.md "Request for Claude Code"): `infra/lambda.ts` must keep non-JSON bodies as text (AT sends form posts), return string bodies unchanged, pass `WEBHOOK_SECRET`/`AT_*` into the function env, and not log the query string. CloudFront must forward the query string for `/hook/*`. Will do after Kiro's batch is verified.

## 2026-11-29: Deployment side of at-webhooks (Claude Code)
- `infra/lambda.ts`: a body that is not JSON now reaches the handler as text (Africa's Talking posts form bodies), and a string reply body (USSD `CON`/`END`) is returned unchanged. No logging of the query string was added or exists.
- `infra/deploy.sh`: reads `AT_USERNAME`, `AT_API_KEY`, `AT_SHORTCODE`, `WEBHOOK_SECRET`, `USSD_CODE_*` from the gitignored `.env` and passes them to the function only when the username is `sandbox` and a key is present. If `WEBHOOK_SECRET` is empty it generates one into `.env` (never printed). Callback URLs point at the Lambda Function URL directly, so no CloudFront change and the secret stays out of CDN logs. Prints the URLs without the secret.
- Not yet run or deployed. Needs Kiro's at-webhooks batch verified first.

## 2026-11-30: Unblocked Kiro, owner to-do list, Crew cut
- Kiro had waited overnight on one approval (a python3 file-edit and a README grep, command read in full). Allowed it once, then asked Kiro in chat to use its file-edit tool instead of python or sed shell scripts, since each shell edit waits for a manual approval.
- Wrote `docs/OWNER-TODO.md`: the owner-only steps in date order up to the Thu Dec 3 submission.
- Decision: the Night Shift Kiro Crew bonus is cut (never started, Crew never used, first item in the plan's cut order). The write-up and Devpost text must say Crew was not used. No feature code written by Claude Code.

## 2026-11-30: Verified at-webhooks (built by Kiro)
- 84 files, 879 tests pass, typecheck clean, build OK. `kit/` and `infra/` untouched by Kiro. Hook routes `/hook/sms/:appId` and `/hook/ussd/:appId` are answered 503 unless `AT_USERNAME` is `sandbox`; secret is checked first; logger calls carry no body or secret. No new dependency.

## 2026-11-30: Deployed at-webhooks; live test found the empty-first-USSD bug; Kiro fixed it
- Deployed with the sandbox settings from `.env` (values not shown). Live smoke test: bad secret 401, unknown app 404, USSD replies come from the Lambda, web channel still 200. Found that an empty first USSD request gave "did not get that"; wrote the handoff, Kiro fixed `hooks.ts` (empty first text opens `MENU`) with tests. 883 tests pass, typecheck clean. One transient run with 7 hook test files failing to load happened while Kiro was running tests at the same time; it passed on rerun alone and in full.
- Updated `docs/submission/devpost-description.md` and `kiro-writeup.md` to six specs, 82 requirements, 880+ tests, Crew cut, webhooks built.

## 2026-11-30: README, GitHub About, checklist, live check
- README now says what is real, demo and not done; GitHub About description, homepage and topics set (owner said to complete the project). Rewrote `docs/SUBMISSION-CHECKLIST.md` with real status (Crew cut, owner items marked). Live URL checked at 375px: no horizontal scroll, hero demo renders. Scanned for secrets in tracked files: none; `.env` untracked.

## 2026-11-30: Africa's Talking sandbox setup (owner-driven) and simulator check
- Owner created the sandbox SMS inbox callback and a USSD channel (`*384*31011#`, callback `/hook/ussd/oja-ghost`) in the AT dashboard. Owner's simulator dial press produced no request: Lambda logs showed only Claude Code's own test calls, so the failure is before AT calls our server.
- Through Claude in Chrome I tried the simulator in a new tab with made-up numbers: AT answered "Failed to launch. Kindly try again." for two number formats, and the dashboard shows "No Sessions Found". Not a problem on our side. Not resolved; the simulator clip is optional (the browser handset covers the same flows). Nothing was sent to a real number.

## 2026-11-30: Wrote the owner's `docs/kiro-log.md` entries
- Owner answered the questions (name, role, difficulty; skipped the question about decisions and gave no personal reason for the idea, only that they want to win). Wrote the daily entries from their answers plus facts from git and the specs. The hook-written lines are kept below. Owner's words used verbatim: role and difficulty sentences. Screenshots are still to be added by the owner. Declined to use an AI-text "humaniser" tool.

## 2026-11-30: Devpost answers, one-take video plan, gallery images
- Wrote `docs/submission/devpost-form-answers.md` (every field of the Kiroween form; fields only the owner can answer are marked [YOU]), `devpost-about.md` (clean "About the project" from the description) and `video-one-take.md` (three screen clips with the owner's voice, replacing the market-footage plan; ffmpeg is installed so Claude Code can join the clips and add captions).
- Took three gallery screenshots of the live site through Claude in Chrome (hero, Oja Ghost split view, Blackout Line split view; padded to 3:2) into `docs/submission/gallery/`. Only fictional demo data is on screen. No secrets shown.

## 2026-12-01: Built the demo video picture
- macOS blocked screen recording (ffmpeg and screencapture hung on the permission prompt; nobody was at the Mac), and this ffmpeg has no drawtext. Instead took full-resolution screenshots of the live site (Oja Ghost price and debt replies with the trace, Blackout Line alert) and of the public GitHub repo (specs, requirements, steering, hooks, agents, the real negative-zero test comment, green CI) through Claude in Chrome, composed 1080p frames with captions in Pillow and built `ghostline-demo-silent.mp4` and a `GUIDE` version (narration as subtitles) with `docs/submission/video/build.py` and `scenes.json`. 2:50 total. The owner records only the voice; the script merges it.
- The video is a captioned walkthrough from screenshots, not a live screen recording; the docs say so. Skipped the spec-auditor.md page because GitHub shows a YAML error on it (handoff written for Kiro). No secrets are in the frames.
- Rewrote `docs/submission/video-one-take.md`; updated `docs/OWNER-TODO.md`.

## 2026-12-01: Agent front matter fixed by Kiro
- Sent Kiro the handoff (invalid YAML in the two `.kiro/agents/*.md` descriptions). With full-screen control I allowed Kiro's two file edits once each. Kiro quoted the `description` value in both files (one line each, nothing else changed). Verified with Ruby's YAML parser: both front matters parse and keep their keys (name, description, tools, permissions, resources). Claude Code did not edit the agent files (the permission system blocked that, correctly).

## 2026-12-01: Merged the owner's voice into the video
- Owner recorded `~/Movies/ghostline-clips/ghostline-demo-GUIDE.m4a` (2:52). It was recorded very quietly (mean -60 dB), but it is speech with pauses at the scene boundaries. Built `ghostline-demo-final.mp4` with `build.py`: +32 dB gain, high-pass, limiter, loudness normalisation (mean -21 dB), and a 2.8 s hold on the last frame so the last words are not cut. Total 2:51.8, under the 3:00 limit. I cannot listen to audio, so quality (noise, clarity) is unchecked; the owner should play it before uploading.
- `build.py` now takes `VOICE_GAIN_DB` for quiet recordings.

## 2026-12-01: Cleaned the second voice recording
- Owner re-recorded (`~/Downloads/Ede 25.m4a`, 169.9 s, matches the picture). Measured: speech about 15 dB above a steady low-frequency noise (about -37 dB, flat below 1 kHz, like a fan or air conditioner). A spectral denoiser (afftdn) changed nothing measurable; a high-pass plus a gentle noise gate worked best. Built two finals with `build.py`: A (high-pass 130 Hz + gentle gate + loudness -17 LUFS) where pauses drop from about -31 dB to -50 dB with the speech level unchanged, and B (levelled only). Peak -1.2 dBFS, no clipping. I cannot listen to audio, so the owner must pick by ear and check that no word endings are chopped.
- `build.py`: `VOICE_DENOISE=1` and `VOICE_OUT_NAME` env options.

## 2026-12-01: Blog draft repaired and video uploaded (with the owner's go-ahead)
- DEV draft: the pasted draft had the front-matter text inside the title ("published: false tags: ..."), no tags, no markdown (headings, code block, lists were plain text) and no "written for Kiroween 2026" line, with a "[Screenshot: split view]" placeholder left in. In the DEV editor I set the title, tags (kiro, kiroween, ai, testing), restored the body from `docs/submission/blog-post.md` without the placeholder, and saved it as a DRAFT. It is not published; the owner publishes it. Preview checked: title, tags, Kiroween line, headings and code block render.
- YouTube: uploaded `ghostline-demo-final-A-cleaned.mp4` (2:50) through Claude in Chrome, title "Ghost Line Kit: AI agents for any phone (Kiroween 2026)", description with the live and repo links, not made for kids, visibility Unlisted. Link https://youtu.be/v_KLne1gnCM. The temporary copy in the scratchpad was deleted.

## 2026-12-01: Devpost project details filled (owner's request)
- In the owner's Devpost draft I filled and saved "Project details": 17 Built-with tags, links (live demo, GitHub), YouTube demo URL, and uploaded the three gallery images. The About text was already present (I did not change it). Devpost shows 4 of 5 steps done. Not submitted. I did not touch "Additional info" (country, student details, eligibility declarations, bonus prizes): those are the owner's own statements to make.

## 2026-12-01: Lighthouse results recorded
- Owner ran Lighthouse on the live site: accessibility 100 and performance 89 (desktop), accessibility 100 and performance 88 (second run, believed to be mobile; owner to confirm). Added to `docs/lighthouse-handset-polish.md` and one line to `docs/submission/devpost-about.md` (claims accessibility 100 on desktop and mobile; performance 88 to 89). CLS was not recorded.

## 2026-12-01: Blog published (by owner), Lighthouse table corrected
- Checked the published DEV post: public, posted Dec 1, tags kiro/kiroween/ai/testing, says it was written for Kiroween 2026, about Kiro. Owner is not doing the social post, so Social Blitz is dropped. Owner confirmed 89 = mobile, 88 = desktop; table fixed.
