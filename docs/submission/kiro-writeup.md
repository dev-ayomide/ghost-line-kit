<!--
DRAFT written by Claude Code on 2026-11-29 from docs/claude-code-log.md, .kiro/ and git history.
Strict rule: only what the repo supports. Sections marked "Not used yet" must be rewritten if the work gets done.
docs/kiro-log.md is currently empty; the owner must dictate entries there. Nothing below depends on it.
-->

# How we used Kiro

## Who did what (read this first)

Kiro wrote all feature code: the kit (`kit/`), the Phantom Handset (`phantom-handset/`) and both apps (`apps/oja-ghost`, `apps/blackout-line`), and wrote every spec. Claude Code did the repository setup, CI, AWS deployment scripts, test and typecheck verification of each Kiro batch, and the documentation. Claude Code also operated the Kiro IDE on the owner's computer, with the owner's permission, typing the owner's prompts and decisions into Kiro's chat and approving Kiro's shell prompts one at a time. The owner made the product decisions (for example, approving dependencies and the family-consent design). Every step is logged in `docs/claude-code-log.md`, and the git history shows the batches (commit messages say "built by Kiro; verified by Claude Code").

## Kiro IDE, CLI, Web and Crew

- **IDE: used for everything.** All four specs and all feature code were produced in the Kiro IDE (Spec mode, then task execution).
- **CLI: not used.**
- **Web: not used.**
- **Crew: not used.** The plan had a "Night Shift" Kiro Crew app; we cut it to protect the quality of the two apps. `crew-app/night-shift/` is a placeholder folder and nothing in it runs.

## Spec-driven development vs vibe coding

Every feature went through requirements, design and tasks, with a human review between each stage, before any code was written.

| Spec | Requirements | Design | Tasks |
|---|---|---|---|
| [`kit-core`](../../.kiro/specs/kit-core/requirements.md) | 18 | [design.md](../../.kiro/specs/kit-core/design.md) (10 numbered properties) | [tasks.md](../../.kiro/specs/kit-core/tasks.md) |
| [`phantom-handset`](../../.kiro/specs/phantom-handset/requirements.md) | 17 | [design.md](../../.kiro/specs/phantom-handset/design.md) | [tasks.md](../../.kiro/specs/phantom-handset/tasks.md) |
| [`oja-ghost`](../../.kiro/specs/oja-ghost/requirements.md) | 13 | [design.md](../../.kiro/specs/oja-ghost/design.md) | [tasks.md](../../.kiro/specs/oja-ghost/tasks.md) |
| [`blackout-line`](../../.kiro/specs/blackout-line/requirements.md) | 11 | [design.md](../../.kiro/specs/blackout-line/design.md) | [tasks.md](../../.kiro/specs/blackout-line/tasks.md) |
| [`handset-polish`](../../.kiro/specs/handset-polish/requirements.md) | 10 | [design.md](../../.kiro/specs/handset-polish/design.md) | [tasks.md](../../.kiro/specs/handset-polish/tasks.md) |
| [`at-webhooks`](../../.kiro/specs/at-webhooks/requirements.md) | 13 | [design.md](../../.kiro/specs/at-webhooks/design.md) | [tasks.md](../../.kiro/specs/at-webhooks/tasks.md) |

What the spec process caught that quick prompting would likely have missed, with evidence in the files:

- The kit's `STOP` handling could not tell "never wrote to the line" from "stopped", which matters for invited family members. Kiro found this while writing the Blackout Line design and proposed a kit amendment (K1) with a required test (`kit/test/stop-record.test.ts`). See the "Decisions that need your approval" table in the [blackout-line design](../../.kiro/specs/blackout-line/design.md).
- Kiro found that the kit's own `MORE` continuation could split an alert summary and push the source into a later message, so the design replaced it with whole-summary paging (change C1 in the same design).
- Kiro refused to write demo-ZIP coordinates from memory and asked for a verified source (see the question at the end of the blackout-line tasks before the owner answered it).

- While reading the code for `at-webhooks`, Kiro found that the deployed Lambda adapter would turn Africa's Talking's form posts into `undefined` and wrap `CON`/`END` replies in JSON quotes, and wrote that into its design as a request for Claude Code (`infra/lambda.ts`, which Kiro does not edit). It also kept the existing plain handler instead of adding the Hono dependency that `tech.md` names, and asked for approval of that decision.
- A live test of the deployed routes (by Claude Code) found a bug the offline tests missed: an empty first USSD request got "did not get that" instead of the menu. It went to Kiro as a handoff note (`docs/HANDOFF-TO-KIRO.md`, 2026-11-30) and was fixed there. [UPDATE: confirm once Kiro's fix is verified.]

Honest note on process cost: spec mode is slower than a single prompt. We accepted that because the specs became the tests and the review checklist.

## Steering

Five steering files in [`.kiro/steering/`](../../.kiro/steering/): `product.md`, `tech.md`, `structure.md`, `feature-phone-ux.md`, `security.md`. Honest provenance: the first versions were written in the project handoff (by Claude in claude.ai, committed on 2026-11-12 in `d157ed0`) before any Kiro work, not generated inside Kiro. Kiro read them for every spec. Later edits record owner decisions (dated dependency approvals in `tech.md`, the plain-`N` currency rule in `feature-phone-ux.md`) and were made by Claude Code at the owner's direction. They fix the stack, the approved-dependency list (each approval is dated in `tech.md`), the SMS and USSD limits, the emergency copy rules ("lead with the action, then the source"; no jokes, no emoji) and the privacy rules (mask numbers, no message bodies in logs, STOP and DELETE honoured). One steering change was driven by a real constraint: replies use plain `N1,500` instead of the naira sign so they stay GSM-7 (`feature-phone-ux.md`).

## Property-based testing

fast-check property tests are part of the specs. There are 32 `*.pbt.test.ts` files across `kit/test`, `apps/oja-ghost/test`, `apps/blackout-line/test` and `phantom-handset/test`, run under `pnpm test:pbt` and in CI with `FC_NUM_RUNS=1000`.

Examples of the properties: segments never exceed their limit and concatenate back to the original text ([`kit/test/split.pbt.test.ts`](../../kit/test/split.pbt.test.ts)); menus fit the screen budget ([`kit/test/menu.pbt.test.ts`](../../kit/test/menu.pbt.test.ts)); a debt ledger balance equals the sum of its transactions ([`apps/oja-ghost/test/ledger.pbt.test.ts`](../../apps/oja-ghost/test/ledger.pbt.test.ts)); an alert summary never drops its action instruction or its source ([`apps/blackout-line/test/summary.pbt.test.ts`](../../apps/blackout-line/test/summary.pbt.test.ts)).

### The bug fast-check actually found

In [`kit/test/store.pbt.test.ts`](../../kit/test/store.pbt.test.ts) (lines 111 to 125), the Store contract test failed intermittently when run with `FC_NUM_RUNS=5000`. The comment in the file records it:

> Regression: found by fast-check (FC_NUM_RUNS=5000), e.g. seed 2057298555, counterexample `["a", [], {"": -0}]`. Writing -0 and reading it back gave 0, so toEqual failed intermittently. JSON drops the sign of negative zero, so the Store contract is defined on JSON-serialisable values and the generator normalises -0 to 0.

The shrunk input was a nested negative zero. The result was a corrected contract (stores hold JSON-serialisable values) and a named regression test. This is a real counterexample but a small one, a contract bug rather than a user-facing money bug. We say so because the plan for the video originally described a different bug (an amount like N1,500 being split across SMS segments); the repository has no record of fast-check finding that, so we do not claim it. The same style of edge case showed up in [`kit/test/intent.pbt.test.ts`](../../kit/test/intent.pbt.test.ts) (negative zero in an intent parameter, and a `__proto__` string parameter that must round-trip as plain data); the file describes the first as "found as a modelling issue".

Other regression tests in the repo were found by reasoning or by manual use, and the files say so (for example `apps/oja-ghost/test/money.pbt.test.ts`: "found by reasoning, not by fast-check"; `apps/oja-ghost/test/parse.test.ts`: the "how much does bola owe" mis-routing, found when driving the real app through the handset server).

## Custom agents

Two custom agents in [`.kiro/agents/`](../../.kiro/agents/), written by Kiro and both read-only (write and shell are denied in their permission rules):

- [`spec-auditor.md`](../../.kiro/agents/spec-auditor.md): checks that every acceptance criterion in a spec has a task and a test, and that every criterion asking for a property-based test has a real property.
- [`ussd-menu-designer.md`](../../.kiro/agents/ussd-menu-designer.md): turns a feature idea into a USSD menu tree and counts every screen against the limits in `kit/src/limits.ts` (140-character screens, 5 options).

What the Spec Auditor actually did: on 2026-11-29 Kiro ran it on `blackout-line`. It reported real gaps, which Kiro then fixed on the owner's instruction: three safety-relevant behaviours whose tests were optional and unwritten (alerts never fetched in demo or simulation mode, family invitations, the DELETE sweep), two places where the spec text did not match the code, tests called "regression" that came from reasoning and not from fast-check, and a task ticked with no record. The new tests are `apps/blackout-line/test/sources.test.ts`, `invite.test.ts` and `erase.test.ts`; the naming rule is now in `.kiro/steering/tech.md` ("Name tests honestly"). The commit is `43bd56f`.

Not done: the USSD Menu Designer has not been used on a real feature yet, and we have not compared it in the IDE and the CLI.

## Agent hooks

Seven small files in [`.kiro/hooks/`](../../.kiro/hooks/) define four behaviours, each running one fixed command and nothing else:

- property tests on save in `kit/src/format/**` (`format-property-tests-on-save.json`);
- an import-boundary check for `apps/**` on create and on save (`check-app-imports-on-*.json`, with `check-app-imports.mjs`);
- a one-line factual log entry when a spec file is created or saved (`spec-change-log-on-*.json`, append-only to `docs/kiro-log.md`);
- a scripted-fixture drift check (`fixture-drift-check-on-save.json`).

What we observed, honestly: the spec-change hook fired when Kiro created the `handset-polish` spec files on 2026-11-29 and appended two factual lines to `docs/kiro-log.md` (its commands needed one approval each). It did not fire for earlier spec edits made by Kiro's own agent that same day, and we did not find out why. The import check script and the fixture drift test were run from the command line and pass; we did not watch those two hooks fire inside the IDE. The import boundary is also enforced by tests (`kit/test/encapsulation.test.ts`).

## MCP

**Not used yet.** No MCP server is configured for the project. [UPDATE if a GitHub MCP or a custom HTTP MCP gets built.]

## Kiro powers

**Not used.**

## Where Claude Code fits

Claude Code owned: the monorepo plumbing and CI (`.github/workflows/ci.yml`), the AWS deployment scripts (`infra/`), verification (running the full suite and typecheck after every Kiro batch, reviewing diffs, checking import boundaries and that no limits are hard-coded), and the docs. It wrote no feature code. When it found a bug in Kiro's code (for example the Oja Ghost parser mis-routing), it wrote the note in `docs/HANDOFF-TO-KIRO.md` and Kiro fixed it. It also corrected its own mistakes in the log (see the "Correction" entry about the dotted-capital-I test).
