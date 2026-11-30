# Kiro log

One entry per day: date, Kiro feature used, what it did, screenshot path.

Written by Ayomide with Claude Code's help (Claude Code supplied dates and file names; the "What I did" lines are from Ayomide's own answers). How the work was split: I told Claude Code what to do, read what Kiro wrote, and said yes or no. I checked each decision before I approved it. Claude Code typed my prompts into Kiro's chat on my instruction; Kiro wrote the specs and the code. The hard part for me was managing what to build and my time around exams.

## 2026-11-12
- Kiro feature: none yet.
- What happened: repo, CI and steering files were set up. The steering files came from the project plan written before Kiro was used, not generated in Kiro.
- What I did: I read the plan, agreed the idea (two apps, Skeleton Crew category) and told Claude Code to set up the repo.
- Screenshot: n/a

## 2026-11-14
- Kiro feature: Spec mode (requirements, design, tasks).
- What Kiro did: wrote the `kit-core` spec: 18 requirements, a design with 10 numbered properties, and a task list. It asked how to authenticate webhooks.
- What I did: I read the requirements and approved them. I said yes or no to Kiro's questions after checking them.
- Screenshot: `.kiro/specs/kit-core/` (add a screenshot from Kiro)

## 2026-11-18 and 2026-11-19
- Kiro feature: task execution.
- What Kiro did: built the kit (SMS splitting, USSD menus, sessions, store, Bedrock provider, adapters, rate limiter, logger) with property tests. 232 tests at the end of this stage.
- What I did: I told Claude Code to run the tasks group by group, and I approved Kiro's shell commands and the `@types/node` dependency when it asked.
- Screenshot: task list view (add)

## 2026-11-19
- Kiro feature: Spec mode, then task execution.
- What Kiro did: wrote the `phantom-handset` spec (17 requirements), then built the browser phone, server, trace panel and landing page. It asked before adding `zod`.
- What I did: I approved `zod` and the kit changes after reading why Kiro wanted them.
- Screenshot: `.kiro/specs/phantom-handset/` (add)

## 2026-11-19 to 2026-11-20
- Kiro feature: Spec mode, then task execution.
- What Kiro did: wrote the `oja-ghost` spec (13 requirements) and built prices, the debt book, reminders and the delete sweep, with property tests.
- What I did: I approved the plain `N` instead of the naira sign (so replies stay cheap SMS), `zod`, and a small kit change so STOP is respected.
- Screenshot: `.kiro/specs/oja-ghost/` (add)

## 2026-11-21
- Kiro feature: Spec mode, then task execution.
- What Kiro did: wrote the `blackout-line` spec (11 requirements) with a consent design for family messages, and proposed two kit changes. Later it fixed a parser bug that Claude Code found when testing the real app.
- What I did: I approved the family opt-in rule (nobody is messaged until they reply YES), the two kit changes and the demo ZIP table.
- Screenshot: `.kiro/specs/blackout-line/` (add)

## 2026-11-29
- Kiro feature: task execution, custom agent, hooks, Spec mode.
- What Kiro did: built Blackout Line (alerts, family check-ins, simulation mode) with property tests; ran the Spec Auditor agent, which found missing safety tests that Kiro then wrote; wrote the `handset-polish` spec (10 requirements) and built it.
- What I did: I approved the ZIP data download from the Census, the AWS spend for the live site, and choosing sandbox only for Africa's Talking. I checked each question before I answered it.
- Screenshot: task list view (add)

## 2026-11-30
- Kiro feature: Spec mode, task execution.
- What Kiro did: wrote and built `at-webhooks` (Africa's Talking sandbox SMS and USSD routes, 13 requirements), then fixed a bug found on the live site (first USSD dial showed an error instead of the menu).
- What I did: I approved Kiro's six design decisions, set up the Africa's Talking sandbox callbacks myself, and tried the simulator, which would not launch.
- Screenshot: `.kiro/specs/at-webhooks/` (add)


## 2026-11-29
- handset-polish/requirements.md: created, 10 requirements (chips, app switcher, hero demo, trace labels, stats strip, statistic source, performance, rate-limit line, per-number sample book)
- handset-polish/design.md: created, 9 component sections, error table, test table (required and optional), traceability, 11 decisions for the owner
- handset-polish/tasks.md: created, 9 task groups (rate limit, per-number book, stat source and stats, chips and switcher, trace labels, hero demo, strip, performance, checkpoint), optional tasks starred
- handset-polish/tasks.md: ticked 1.1-1.5, 2.1-2.4, 3.1-3.6, 4.1-4.5, 5.1-5.2; added "Implementation notes" section (6 bullets on differences from design.md)
- handset-polish/tasks.md: ticked 6.1, 7.1, 8.1, 9.1; 8.2 left open with a note pointing to docs/lighthouse-handset-polish.md; added "Implementation notes (groups 6 to 9)" section
- at-webhooks/requirements.md: created, 13 requirements (hook routes, auth, form body, SMS, USSD, codes, Blackout Line sms, logging, wrappers, offline tests, docs, scope), PBT-marked, test map
- at-webhooks/design.md: created, architecture, 5 components, error table, 6 properties (P1-P6), request for Claude Code on infra/lambda.ts, 6 decisions for the owner
- at-webhooks/tasks.md: created, 9 task groups (form parser, hook logic, handler routes, wiring, Node listener, checkpoint, docs, hand-off note, final checkpoint), none ticked
- at-webhooks/tasks.md: added one note line for the 2026-11-30 fix (empty first USSD text now sends MENU to the processor; tests in hooks.ussd.pbt.test.ts)
