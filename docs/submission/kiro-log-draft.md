<!--
DRAFT by Claude Code, 2026-11-29. This is NOT docs/kiro-log.md. docs/kiro-log.md is yours: rewrite what is true for you, in your own words, and paste it there.
Everything in the "What Kiro did" column is checked against git history and the specs. The "Typed by" column is honest on purpose: most prompts were typed into Kiro by Claude Code on your instructions, and the write-up says so.
-->

# Kiro log: draft to rewrite in your own words

## How to use this

1. For each day, keep the **Kiro feature** and **What Kiro did** facts. Rewrite the **Prompt** and **What I did** in your own words. Only claim what you actually did.
2. What you can truthfully claim as yours: the idea, the product decisions (every answer you gave in the question dialogs is a decision), reviewing specs and approving or rejecting them, approving dependencies, choosing the cuts, and telling Claude Code to drive Kiro.
3. What you should not claim: typing prompts you did not type. Say "I directed Claude Code to prompt Kiro" or "I approved the prompt".
4. Add a screenshot path for each entry (take them from Kiro: requirements, design, tasks, task run). Screenshots from the days you did not take any: use a current screenshot of the same spec file and write the real date it was made; do not back-date.
5. One entry per day: date, Kiro feature used, what it did, screenshot path (the header of `docs/kiro-log.md` asks for exactly this).

## Day by day

| Date | Kiro feature | What Kiro did (checked) | Prompt (gist) and who typed it | What I did (rewrite) | Screenshot |
|---|---|---|---|---|---|
| Nov 12 | None | No Kiro work. Repo, monorepo, CI and the steering/plan files were created (steering was written in the handoff by Claude in claude.ai, setup by Claude Code). | n/a | [e.g. "I set up the project and decided the idea, the two apps and the category."] | n/a |
| Nov 14 | Spec mode (requirements, design, tasks) | Wrote the `kit-core` requirements (18, with property-test marks), a 718-line design with 10 numbered properties, and the task list. Asked open questions, for example how to authenticate webhooks. | Spec 1 brief from `docs/KICKOFF.md` (SMS/USSD adapters, sessions, format module, agent core, store). Typed by Claude Code in Kiro's chat, on my instruction. | [e.g. "I read the requirements and chose: secret token in the callback URL, the AWS packages, the timeout boundary."] | `.kiro/specs/kit-core/` |
| Nov 18 to 19 | Task execution (spec task runs) | Built the kit: format module (SMS split, GSM-7/UCS-2, USSD menus), session state machine, store (memory and DynamoDB), intent schema, tool registry, LLM provider (Bedrock), the three adapters, rate limiter, logger, message processor. Wrote the property tests. 232 tests at the end of this stage. | "Run groups 1 to 2", "Run groups 3 to 7" and so on. Typed by Claude Code; Kiro's shell prompts approved one at a time. | [e.g. "I approved `@types/node` when Kiro asked, and told it to continue group by group."] | task list view |
| Nov 19 | Spec mode, then task execution | `phantom-handset` spec (17 requirements, a 554-line design), then built the browser phone, the Node server, trace panel, landing page and scripted replays. Asked before adding `zod`. | Spec 2 brief with my boundary decision: the browser UI is a pure HTTP client. Typed by Claude Code. | [e.g. "I decided no new HTTP library, approved zod for the server, approved two kit amendments."] | `.kiro/specs/phantom-handset/` |
| Nov 19 to 20 | Spec mode, then task execution | `oja-ghost` spec (13 requirements, design, tasks), then built the money, ledger, prices, parser, tools, flows, reminder dispatcher, seed and delete sweep, with property tests. | Spec 3 brief. Typed by Claude Code. | [e.g. "I chose plain `N` instead of the naira sign, approved zod and the `isSubscribed` kit change."] | `.kiro/specs/oja-ghost/` |
| Nov 21 | Task execution | Put the real Oja Ghost into the handset; later fixed the "how much does bola owe" mis-routing and added example tests, after Claude Code found the bug in a live check and wrote it up. | "Run tasks 14.1 and 14.2"; "fix the parser" (from a handoff note). Typed by Claude Code. | [e.g. "I approved the swap and the fix."] | test output |
| Nov 21 | Spec mode | `blackout-line` requirements (11) with a consent design for family messages, then a 513-line design that proposed two kit amendments (K1, K2) and eight requirement changes (C1 to C8). | Spec 4 brief plus my privacy notes. Typed by Claude Code. | [e.g. "I approved the opt-in consent design, K1, K2 and C1 to C8, and chose a demo ZIP table over the full file."] | `.kiro/specs/blackout-line/` |
| Nov 29 | Spec mode, then task execution | Wrote `blackout-line` tasks, then built kit amendments K1 and K2 with tests, config with a verified ZIP table, NWS parsing, and the alert summariser with the required property test (P1). | "Run tasks 1.1 to 5.4". Typed by Claude Code. | [e.g. "I approved the Census download for the ZIP data."] | task list view |
| Nov 29 onward | [fill in as it happens] | Blackout Line batch 2 (family, check-ins, simulation, erase, `createBlackoutLine`). [UPDATE after it finishes.] | | | |

## The prompts, in your words

You asked for the prompts to rewrite. These are the real prompts in the order they were sent, shortened. Replace the wording with how you would say it, but keep what they asked for.

1. **kit-core spec (Nov 14).** "Create a spec for the kit: channel adapters (web, SMS, USSD), a session state machine, a format module (SMS segments, USSD menus), an agent core with an LLM provider, and a store. Requirements in EARS. Mark which should be property-tested. Required properties: messages never split a word, a number or an amount; every segment is within its limit; segments rebuild the text; sessions resume or end cleanly; menus fit the screen."
2. **Execution prompts (Nov 18 to 19).** "Run the next group of tasks, skip the optional ones, stop and report with test counts."
3. **phantom-handset (Nov 19).** "Create a spec for a browser feature phone with a keypad, LCD and a split trace view. The browser app must be a plain HTTP client; the server uses the kit. Meet WCAG AA."
4. **oja-ghost (Nov 19).** "Create a spec for the trader assistant: price check, report a price with outlier rejection, a debt book, reminders, English and Pidgin, demo data clearly labelled."
5. **Decisions you made via the question dialogs** (these are yours): `@types/node` approved for kit and handset; `zod` approved for the handset server, Oja Ghost and Blackout Line; kit amendments (`onTrace`, `channel`, `isSubscribed`, K1, K2); plain `N` instead of the naira sign; family opt-in consent design; HELP means "I need help"; ZIP data from a verified Census file; generic NWS User-Agent; AWS spend for the live URL; sandbox-only for Africa's Talking.
6. **blackout-line (Nov 21).** "Create a spec for the disaster line: ZIP alerts from the National Weather Service (action first, source always), nearest shelter from a labelled demo set, OK/HELP check-ins to a family list, simulate-storm mode. Propose a consent and abuse design for family messages."

## One sentence you can use for honesty

"I directed the work and made the decisions; Claude Code typed my instructions into the Kiro IDE and ran the verification after every batch, and Kiro wrote the specs and the code."
