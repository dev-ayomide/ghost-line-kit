# Implementation Plan: at-webhooks

## Overview

This plan adds `POST /hook/sms/:appId` and `POST /hook/ussd/:appId` to the pure handler in `phantom-handset/server`, wires a real `SmsAdapter` for Blackout Line's webhook set, and documents how to point the Africa's Talking sandbox at the deployed URL. It does not change `kit`, adds no dependency, and does not edit `infra/`.

Order: the pure pieces first (form parser), then the handler routes, then wiring, then the Node listener, then docs. Tests without a star are **required**. Tasks marked `*` are optional. Every choice uses the default in `design.md`, "Decisions for the owner". If you decide differently, only the task in brackets changes.

Stop rule: if any task needs a new dependency, stop and ask first.

## Tasks

- [x] 1. Form body parser
  - [x] 1.1 Create `phantom-handset/server/form-body.ts` with pure `parseFormBody(raw)` using `URLSearchParams`, and `normaliseBody(body)` (JSON text, form text, or object)
    - _Requirements: 4.1, 4.2, 4.4_
  - [x] 1.2 Write the required PBT `phantom-handset/test/form-body.pbt.test.ts`
    - **Property P2:** for any record of strings, `parseFormBody(new URLSearchParams(r).toString())` equals `r` (include `+ % & = * #`, spaces, non-ASCII)
    - Example (edge case, from reasoning): repeated key keeps the last value
    - _Requirements: 4.3_

- [x] 2. Hook logic
  - [x] 2.1 Create `phantom-handset/server/hooks.ts` with `HookDeps` and `handleHook(kind, appId, req, deps)` as in design section 3: adapter parse first (401), then app lookup (404), then payload (400), then processor, then SMS `send` to `inbound.from` only, or USSD `formatResponse` through `UssdAdapter.send`
    - Empty USSD output gives `END` plus a short fixed copy (Decision 6). Errors give no stack trace
    - Log only `HOOK_SMS_INBOUND`, `HOOK_USSD_INBOUND`, `HOOK_REPLIED`, `HOOK_REJECTED` with id, masked number (`maskPhoneNumber`) and lengths
    - _Requirements: 2.1, 2.2, 2.4, 3.1, 3.2, 3.3, 5.1, 5.2, 5.3, 6.1, 6.2, 6.3, 6.5, 6.6, 9.1, 9.3_
  - [x] 2.2 Write the required PBTs in `phantom-handset/test/hooks.auth.pbt.test.ts`
    - **Property P1:** any secret other than the configured one gives 401, no processor call, no `fetch` call. The configured secret never gives 401. Also: unset or empty `WEBHOOK_SECRET` gives 401 for every request
    - _Requirements: 2.3, 2.5_
  - [x] 2.3 Write the required PBTs in `hooks.sms.pbt.test.ts` and `hooks.ussd.pbt.test.ts`
    - **Property P3:** `n` processor messages give `n` Fake_Fetch calls to the sandbox URL, each `to` equal to `from`
    - **Property P4:** USSD body starts with `CON ` or `END `, length at most `screenHardCap + 4`, content type `text/plain`
    - _Requirements: 5.4, 6.4_
  - [x] 2.4 Write the required PBT `hooks.privacy.pbt.test.ts`
    - **Property P5:** no log event contains the secret, the message text (longer than 3 characters) or an unmasked number, across good and bad requests
    - _Requirements: 9.2_

- [x] 3. Route the hooks in the handler
  - [x] 3.1 In `server/handler.ts`, add optional `HandlerDeps.hooks`, the `/hook/(sms|ussd)/:appId` match, 405 for non-POST, 503 when `hooks` is undefined, URL-decode of `appId`, and body normalisation. String response bodies carry `content-type: text/plain; charset=utf-8`. Existing routes stay byte-for-byte the same
    - _Requirements: 1.1, 1.2, 1.4, 4.1, 4.5, 10.1, 10.2_
  - [x] 3.2 Write the curl-style example tests in `phantom-handset/test/hooks.routes.test.ts`
    - For each of the four routes: good secret, bad secret, missing secret, wrong app, bad payload, GET. Form body and JSON body both work. The existing `/api/web` tests still pass
    - Use a Fake_Fetch; `MemoryStore`; `TestClock`
    - _Requirements: 1.1, 1.2, 1.4, 2.2, 3.1, 3.2, 3.4, 11.3, 11.4_
  - [x] 3.3 Add `phantom-handset/test/support/no-network.ts`: a setup that replaces the global `fetch` with a function that throws, and register it for the new test files. Add a property **P6** in `hooks.sms.pbt.test.ts` that the throwing global is never called
    - _Requirements: 11.1, 11.2_

- [x] 4. Wiring
  - [x] 4.1 In `server/wire.ts`, add `fetch?` to `SharedDeps`; build `SmsAdapter` (username, key, shortcode, secret from `env`, `fetch` from shared) and `UssdAdapter`; build the hook app set with the real `SmsAdapter` as Blackout Line's `deps.sms` and no `sms` for Oja Ghost; share store, clock, session and rate limiter with the handset set; leave `hooks` undefined unless `AT_USERNAME` is `sandbox`
    - Keep the handset set on `RecordingSms`
    - Log one start-up line with app ids and USSD codes only (no secret, no key)
    - _Requirements: 7.2, 7.3, 8.1, 8.2, 8.3, 8.4, 8.5_
  - [x] 4.2 Write the example tests in `phantom-handset/test/hooks.wiring.test.ts`
    - Blackout Line family invite through the hook uses the Fake_Fetch at the sandbox URL; the same action through `/api/web` uses `RecordingSms` and makes no `fetch` call
    - Oja Ghost gets no `sms` dependency and a reminder-related message sends nothing to a third number
    - A non-`sandbox` `AT_USERNAME` gives 503 on all four routes
    - STOP over SMS stops later replies; rate limit gives no `fetch` call; the same number is limited across web and SMS
    - _Requirements: 5.5, 5.6, 8.1, 8.2, 8.3, 8.4_

- [x] 5. Node listener
  - [x] 5.1 In `server/node-listener.ts`, pass the raw string when `JSON.parse` fails (keep the 8 KB cap), and send string bodies as is with the handler's headers
    - _Requirements: 10.1, 10.2, 10.4_
  - [x] 5.2 Write a short example test that starts the listener on an ephemeral port and posts a real form body to `/hook/ussd/oja-ghost?secret=...`, expecting `CON ` text, with `AT_USERNAME=sandbox` and a Fake_Fetch
    - _Requirements: 6.1, 6.2, 10.4_

- [x] 6. Checkpoint 1
  - [x] Run `pnpm test` and `pnpm typecheck`. Ask me if anything fails or if a dependency seems needed

- [x] 7. Docs and environment
  - [x] 7.1 Add `USSD_CODE_OJA_GHOST` and `USSD_CODE_BLACKOUT_LINE` (names only, with the placeholder codes in a comment) to `.env.example`
    - _Requirements: 7.2, 12.3_
  - [x] 7.2 Add the README section "Africa's Talking sandbox" (about 40 lines): the four callback URLs, how to register them in the sandbox dashboard, how to test with the simulator, a `curl` example with a placeholder secret, the sandbox-only note, the "secret is in the URL" warning, the placeholder codes `*384#` and `*385#`
    - _Requirements: 7.1, 9.5, 12.1, 12.2, 12.4_
  - [x] 7.3 Write a short example test that checks that `.env.example` lists the two new names and that no line of the README section contains a long random-looking value
    - _Requirements: 12.3, 12.4_

- [x] 8. Hand-off note
  - [x] 8.1 Add a short "Needs Claude Code" note at the end of `.kiro/specs/at-webhooks/design.md` is already written ("Request for Claude Code"). Tell the owner in the final message to pass it on. Do not edit `infra/`
    - _Requirements: 10.3, 10.5, 13.1_

- [x] 9. Final checkpoint
  - [x] Run `pnpm test`, `pnpm test:pbt`, `pnpm typecheck`. Confirm that `git diff --stat` shows no change in `kit/`, `infra/` or `package.json` files. Report any property-test counterexample as a named regression example, and any example written from reasoning as an edge case
    - _Requirements: 13.1, 13.2_

## Implementation notes

- The start-up line with the USSD codes is printed by `server/main.ts` with `console.log` (codes are not secret). The `SafeLogger` cannot carry them: it only allows an event code, an id, a masked number and a length.
- Hook messages get a fresh id from `newId`, not AT's `id`, so the id is always safe for the logger. The AT message id is not kept.
- `.env.example` quotes the codes (`"*384#"`) because an unquoted `#` can start a comment in some `.env` parsers.
- `hooks.docs.test.ts` (task 7.3) and `hooks.listener.test.ts` (task 5.2) were added as written. The Node listener now passes a non-JSON body as a raw string, so the web route gets a string for such bodies and still answers 400.
- Not done by Kiro: the `infra/lambda.ts` changes (string body as is, raw text when JSON parse fails, environment variables). Until then the deployed URL answers 400 to real AT form posts.

- 2026-11-30 fix: `hooks.ts` hands the processor `MENU` when the first USSD text is empty (live bug: "did not get that"); chained text like `1*2` still maps to the last choice; tests in `hooks.ussd.pbt.test.ts`.

## Notes

- Requirements covered by PBT: 2.5 (P1), 4.3 (P2), 5.4 (P3), 6.4 (P4), 9.2 (P5), 11.2 (P6).
- The deployed URL will not accept real AT form posts until Claude Code makes the two changes in `design.md`, "Request for Claude Code". The routes and tests work without it.
