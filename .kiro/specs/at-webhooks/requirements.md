# Requirements Document

## Introduction

`at-webhooks` adds two routes to the deployed handler so that the Africa's Talking (AT) **sandbox** can talk to both apps: `POST /hook/sms/:appId` for inbound SMS and `POST /hook/ussd/:appId` for USSD sessions. Today the handler serves only the web channel (`/api/web/:appId`).

The kit already has `SmsAdapter` (it uses the sandbox URL when `AT_USERNAME` is `sandbox`), `UssdAdapter`, `formatResponse` and `verifyWebhookSecret`. This spec wires them to the existing pure handler in `phantom-handset/server`. It does not change `kit`, adds no dependency, and does not edit `infra/`.

Source: `docs/HANDOFF-TO-KIRO.md`, section "2026-11-29: Africa's Talking webhook routes". Owner approved the sandbox only (username `sandbox`; the owner puts the key in `.env`).

Rules from steering that stay binding: phone numbers are masked in logs (`+234****5678`); message bodies are never logged (ids and lengths only); webhooks are authenticated with `WEBHOOK_SECRET` in the query string, compared in constant time, and validated with zod; secrets live in environment variables; rate limits per phone number stay; a broadcast needs human approval; STOP and DELETE are honoured; user-facing errors are short and actionable; replies fit channel limits; apps import only from `@ghostline/kit`.

Findings from reading the code that shape the requirements (details in `design.md`):
- AT posts webhooks as `application/x-www-form-urlencoded`, not JSON. `infra/lambda.ts` and `server/node-listener.ts` only do `JSON.parse`, so a form body arrives as `undefined`.
- The handler's response body is always `JSON.stringify`-ed by both adapters. A USSD reply must be plain text (`CON ...`), so a JSON string with quotes would break the AT simulator.
- `infra/` is not Kiro's. Requirement 10 records what Claude Code must change there.

Property-based tests: requirements marked **PBT** below must have fast-check properties, not only examples. Requirements marked **Example** are covered by example tests.

## Glossary

- **Handler**: `createHandler` in `phantom-handset/server/handler.ts`, a pure function from request to response.
- **Hook_Route**: `POST /hook/sms/:appId` or `POST /hook/ussd/:appId`.
- **AT**: Africa's Talking. **AT_Sandbox**: the AT simulator, reached when `AT_USERNAME` is `sandbox`.
- **Webhook_Secret**: the value of `WEBHOOK_SECRET`, sent by AT as `?secret=...` in the callback URL.
- **App**: one entry of the Handler's `apps` map (`oja-ghost`, `blackout-line`) with its `MessageProcessor`.
- **Form_Body**: an `application/x-www-form-urlencoded` request body.
- **Fake_Fetch**: a test double passed as `SmsAdapter`'s `fetch` option. Tests never reach the network.
- **Masked_Number**: a phone number shown as `+234****5678`.

## Requirements

### Requirement 1: Routes and methods (Example)

**User Story:** As an AT sandbox user, I want one SMS and one USSD callback URL for each app, so that I can register each app separately.

#### Acceptance Criteria

1. THE Handler SHALL serve `POST /hook/sms/:appId` and `POST /hook/ussd/:appId`, where `:appId` is a key of the Handler's `apps` map.
2. WHEN a Hook_Route is called with any method other than POST (and not OPTIONS), THE Handler SHALL respond 405 with a short plain-language error.
3. THE Hook_Routes SHALL work on both runtimes that call the Handler (the local Node listener and the Lambda wrapper) with no change to `HandlerRequest` other than what Requirement 10 states.
4. THE existing routes (`/api/health`, `/api/config`, `/api/web/:appId`) SHALL behave exactly as before.

### Requirement 2: Authentication (PBT)

**User Story:** As the owner, I want only AT to be able to call the hooks, so that nobody can run the apps or send SMS through my account.

#### Acceptance Criteria

1. THE Handler SHALL authenticate every Hook_Route request with `verifyWebhookSecret` against `WEBHOOK_SECRET` (constant-time) before it reads the body, looks up the processor, or calls any adapter's `send`.
2. WHEN the `secret` query parameter is missing or wrong, THE Handler SHALL respond 401 with a short error that does not name the expected value.
3. IF `WEBHOOK_SECRET` is unset or empty, THEN THE Handler SHALL respond 401 to every Hook_Route request (fail closed).
4. THE secret check SHALL come before the app lookup, so an unauthenticated caller cannot tell which app ids exist.
5. FOR ALL secrets that differ from the configured one, THE Handler SHALL respond 401 and SHALL call neither the processor nor `fetch`. FOR the configured secret, THE Handler SHALL NOT respond 401.
6. THE Handler SHALL NOT accept the secret from a header or the body.

### Requirement 3: Unknown app and bad payload (Example)

**User Story:** As a developer, I want clear short errors, so that a wrong URL is easy to fix.

#### Acceptance Criteria

1. WHEN the secret is good and `:appId` is not a key of `apps`, THE Handler SHALL respond 404 with a short error (for example "That app is not available.") and SHALL NOT call any adapter.
2. WHEN the body is missing, is not valid for the channel's zod schema, or has a missing required field, THE Handler SHALL respond 400 with a short error and SHALL NOT call the processor.
3. THE error bodies SHALL NOT contain the secret, the payload, a stack trace, or an internal id.
4. THE 404 and 400 responses SHALL use the same JSON error shape as the existing routes.

### Requirement 4: Form body parsing (PBT)

**User Story:** As the owner, I want the routes to accept what AT really sends, so that the sandbox works.

#### Acceptance Criteria

1. THE Handler SHALL accept a Form_Body (a string) and a JSON object body for both Hook_Routes. JSON is for tests and curl; Form_Body is what AT sends.
2. THE Form_Body parser SHALL be a pure function `parseFormBody(raw: string): Record<string, string>`. IF a key repeats, THEN the last value wins. IF the input is not a string, THEN it is rejected as an invalid payload.
3. FOR ALL records of strings, THE Form_Body parser applied to `new URLSearchParams(record).toString()` SHALL return the same record (round trip), including `+`, `%`, `&`, `=`, `*`, `#`, spaces, and non-ASCII characters.
4. THE parsed object SHALL go through the adapter's `parseWebhook` (which holds the zod schema), not through a second schema.
5. THE Handler SHALL NOT read more than the body cap that the runtime wrapper already enforces.

### Requirement 5: Inbound SMS (Example, with PBT for 5.4)

**User Story:** As a trader or a person in an outage, I want to text the app's number and get a reply by SMS.

#### Acceptance Criteria

1. WHEN an authenticated SMS request is valid, THE Handler SHALL parse it with `SmsAdapter.parseWebhook`, run the App's `MessageProcessor.process` on the result, and send each outbound message with `SmsAdapter.send`.
2. THE reply SHALL go only to the inbound `from` number. THE Handler SHALL NOT add any other recipient.
3. THE Handler SHALL respond 200 with an empty body when the message was processed, even if `send` returned `ok: false` (AT does not need to retry; the failure is logged by message id and length only).
4. FOR ALL valid inbound SMS payloads, THE number of `fetch` calls SHALL equal the number of messages that the processor returned, and every call SHALL go to the sandbox URL when the username is `sandbox`. **PBT**
5. WHEN the sender texts STOP or DELETE, THE processor's existing behaviour SHALL apply unchanged, and no reply SHALL be sent to a stopped number beyond what the kit already allows.
6. THE inbound rate limit and outbound rate limit SHALL stay those of the kit's `RateLimiter`, keyed by phone number. A rate-limited message SHALL produce no `fetch` call.

### Requirement 6: USSD (PBT)

**User Story:** As someone on a feature phone, I want to dial a code and see a menu, so that I can use the app without data.

#### Acceptance Criteria

1. WHEN an authenticated USSD request is valid, THE Handler SHALL parse it with `UssdAdapter.parseWebhook`, run the App's processor, and respond 200 with `Content-Type: text/plain; charset=utf-8` and a body made by `formatResponse`.
2. THE USSD response body SHALL start with `CON ` or `END ` and SHALL never be JSON-quoted.
3. WHEN the processor returns no message (for example, rate limited), THE Handler SHALL respond `END ` followed by the kit's short "try again" text, so that the AT session never hangs on an empty body.
4. FOR ALL valid USSD payloads and processor outputs, THE response body SHALL start with `CON ` or `END `, SHALL be at most `LIMITS.ussd.screenHardCap` plus 4 characters, and SHALL contain no stack trace text or secret. **PBT**
5. THE session id from AT SHALL be passed to the processor as the inbound `sessionId`, so the kit's session state machine resumes the same session.
6. THE Handler SHALL NOT call `UssdAdapter.send` over the network. It does not make network calls.

### Requirement 7: Per-app codes (Example)

**User Story:** As a judge or NGO, I want each app on its own USSD code.

#### Acceptance Criteria

1. THE README section SHALL list `*384#` for Oja Ghost (callback `/hook/ussd/oja-ghost`) and `*385#` for Blackout Line (callback `/hook/ussd/blackout-line`), marked as placeholders until registered with AT.
2. THE codes SHALL be read from the environment variables `USSD_CODE_OJA_GHOST` and `USSD_CODE_BLACKOUT_LINE` (names in `.env.example`, defaults in code) and used only for documentation output and a log line at start-up. THE Handler SHALL pick the app from the URL, not from `serviceCode`.
3. THE two apps SHALL use separate sessions and separate data, as they already do.

### Requirement 8: Blackout Line `deps.sms` (Example)

**User Story:** As a Blackout Line user, I want family invitations and "I'm OK" check-ins to go out as SMS.

#### Acceptance Criteria

1. IN the webhook wiring, `createBlackoutLine` SHALL receive a real `SmsAdapter` as `deps.sms`.
2. IN the handset wiring (`/api/web/...`), `deps.sms` SHALL stay a `RecordingSms`, and the handset SHALL NOT send any SMS.
3. WHEN `AT_USERNAME` is not `sandbox`, THE webhook wiring SHALL NOT create a real `SmsAdapter` for `deps.sms` and SHALL respond 503 "Not available." to Hook_Routes (fail closed). See Decision 2.
4. THE Oja Ghost wiring SHALL NOT receive an SMS adapter. Oja Ghost reminders go only to the trader's own number. THE webhook wiring SHALL NOT change that rule.
5. Blackout Line's own rate limits, consent rules and approval gates SHALL apply unchanged.

### Requirement 9: Logging and privacy (PBT)

**User Story:** As a person whose number is in the system, I want it kept private.

#### Acceptance Criteria

1. THE Handler SHALL log Hook_Route activity through the `SafeLogger` as events with a message id and a length only (for example `HOOK_SMS_INBOUND`, `HOOK_USSD_INBOUND`, `HOOK_REPLIED`, `HOOK_REJECTED`).
2. FOR ALL requests (any secret, any payload, any phone number), no log event SHALL contain the secret, a message body, or an unmasked phone number. **PBT**
3. THE Handler SHALL log a rejected secret as `HOOK_REJECTED` without the supplied value.
4. THE `SmsAdapter` error text (`AT status 401`, `AT request failed`) MAY be logged. THE API key SHALL NOT appear in any log, response, or test snapshot.
5. THE README SHALL say that the callback URL contains the secret, and so the URL itself must be kept private and access logs of any proxy must hide the query string.

### Requirement 10: Runtime wrappers (Example)

**User Story:** As the owner, I want the deployed Lambda to carry AT's real requests.

#### Acceptance Criteria

1. THE Handler SHALL accept `HandlerRequest.body` as an object or a string. A string is a raw Form_Body or raw JSON text.
2. THE Handler SHALL allow a response body that is a string, together with a `content-type` header, and wrappers SHALL send a string body as is (no `JSON.stringify`).
3. THE spec SHALL write the exact change that `infra/lambda.ts` needs as a request for Claude Code (design, "Request for Claude Code"). Kiro SHALL NOT edit `infra/`.
4. THE Node listener (`phantom-handset/server/node-listener.ts`, Kiro's file) SHALL be changed in the same way, so the routes can be tested locally with curl.
5. THE Lambda will pass `WEBHOOK_SECRET`, `AT_USERNAME`, `AT_API_KEY` and `AT_SHORTCODE` from its environment. THE names are in `.env.example`; no value is.

### Requirement 11: Testability without the network (PBT for 11.2)

**User Story:** As a developer, I want every test to run offline.

#### Acceptance Criteria

1. ALL tests SHALL inject a Fake_Fetch into `SmsAdapter`. NO test SHALL call AT.
2. THE tests SHALL fail if the global `fetch` is called (the global is replaced by a throwing stub in the test setup). **PBT** over random payloads checks that only the Fake_Fetch is used.
3. THE curl-style tests SHALL cover, for both routes: good secret, bad secret, missing secret, wrong app, bad payload, wrong method.
4. THE tests SHALL use `MemoryStore` and `TestClock`.

### Requirement 12: README and `.env.example` (Example)

**User Story:** As the owner, I want a short guide to point AT at the deployed URL.

#### Acceptance Criteria

1. THE README SHALL have a short section "Africa's Talking sandbox" with: where to find the deployed URL, the four callback URLs (`https://<host>/hook/sms/oja-ghost?secret=<WEBHOOK_SECRET>` and the three others), how to register them in the AT sandbox dashboard (SMS inbox callback, USSD service code callback), how to test with the AT simulator, and a `curl` example with a placeholder secret.
2. THE section SHALL say that the sandbox reaches only AT's simulator and no real phone is messaged, and that the live account is out of scope.
3. `.env.example` SHALL list `USSD_CODE_OJA_GHOST` and `USSD_CODE_BLACKOUT_LINE` with no secret values. `AT_USERNAME`, `AT_API_KEY`, `AT_SHORTCODE` and `WEBHOOK_SECRET` already exist and stay.
4. THE section SHALL stay under about 40 lines and SHALL NOT contain a real key or secret.

### Requirement 13: Scope (Example)

#### Acceptance Criteria

1. THE change SHALL NOT edit `kit/`, `infra/`, or any file under `.kiro/` other than this spec.
2. THE change SHALL NOT add a dependency. If one is needed, THE work stops and asks the owner (see Decision 1).
3. DELIVERY-report callbacks (`receiveDeliveryReport`) are out of scope for this spec.

## Requirement-to-test map (PBT summary)

| Requirement | Kind |
|---|---|
| 2.5 secrets other than the configured one never reach the processor or `fetch` | **PBT** |
| 4.3 form body round trip | **PBT** |
| 5.4 one `fetch` per processor message, sandbox URL | **PBT** |
| 6.4 USSD body always `CON `/`END `, within the cap | **PBT** |
| 9.2 logs never contain secret, body or full number | **PBT** |
| 11.2 only the Fake_Fetch is ever used | **PBT** |
| everything else | Example |
