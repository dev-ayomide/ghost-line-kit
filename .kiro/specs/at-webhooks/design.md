# Design Document

## Overview

Two routes are added to the existing pure `createHandler` in `phantom-handset/server/handler.ts`. No framework is added: the handler is already a plain function behind two wrappers (Node listener, Lambda), and `tech.md` names Hono, but Hono is not installed and the Lambda wrapper (owned by Claude Code) calls the handler directly. Adding Hono now would add a dependency and a second routing layer, so I keep the pure handler. See Decision 1.

`kit` is not edited. No dependency is added. `infra/` is not edited.

### Findings from reading the code

- `SmsAdapter.parseWebhook` and `UssdAdapter.parseWebhook` already verify the secret (`verifyWebhookSecret`, constant time, fail closed) and validate the body with zod. The error codes are `UNAUTHORIZED` and `INVALID_PAYLOAD`. The handler maps them to 401 and 400.
- Each adapter takes the secret in its constructor (default `process.env.WEBHOOK_SECRET`). `wire.ts` passes it explicitly from `env`, so tests need no `process.env` changes.
- `SmsAdapter.send` posts to the sandbox URL when `username === 'sandbox'`, otherwise to the live URL. It takes `fetch` as an option, which is how tests stay offline.
- `UssdAdapter.send` does no network call; it only builds `CON`/`END` text. The processor already returns one message with `endSession` set for USSD (`processor.ts`, `render`).
- The AT inbound SMS callback sends `from`, `to`, `text`, `date`, `id`, `linkId` as a **form body**. The USSD callback sends `sessionId`, `serviceCode`, `phoneNumber`, `networkCode`, `text` as a **form body**.
- `infra/lambda.ts` and `server/node-listener.ts` both do `JSON.parse(raw)` and return `undefined` when it fails. A form body therefore reaches the handler as `undefined`. Both also send `JSON.stringify(out.body)`, so a string `CON Welcome` would go out as `"CON Welcome"` with quotes.
- `server/wire.ts` builds one `MessageProcessor` per app and shares store, clock and rate limiter. The hooks reuse those processors, so rate limits, STOP, DELETE and sessions behave the same on every channel.
- `wire.ts` passes `RecordingSms` as `sms` to Blackout Line for the handset. The webhook wiring needs a second `getApps` call (or a second processor set) with a real `SmsAdapter`. See "Two app sets" below.

## Architecture

```mermaid
flowchart LR
  AT["AT sandbox"] -- "POST form body ?secret=" --> W["Lambda / Node wrapper"]
  W -- "HandlerRequest (body: string)" --> H["createHandler"]
  H --> R{"route"}
  R -- "/api/web/:appId" --> WEB["existing web path (unchanged)"]
  R -- "/hook/sms/:appId" --> SMS["hooks.ts: handleSms"]
  R -- "/hook/ussd/:appId" --> USSD["hooks.ts: handleUssd"]
  SMS --> PF["parseFormBody"] --> SA["SmsAdapter.parseWebhook"] --> P["app processor (hook set)"]
  P --> SS["SmsAdapter.send"] -- "fetch (fake in tests)" --> ATS["AT sandbox API"]
  USSD --> PF2["parseFormBody"] --> UA["UssdAdapter.parseWebhook"] --> P2["app processor (hook set)"] --> FR["formatResponse"] --> TXT["text/plain CON/END"]
```

## File layout

```
phantom-handset/server/
  form-body.ts        # new: pure parseFormBody(raw)
  hooks.ts            # new: handleSmsHook, handleUssdHook (pure given deps)
  handler.ts          # changed: route /hook/*, accept string body and string response
  wire.ts             # changed: build HookDeps (adapters, hook app set), guard on AT_USERNAME
  node-listener.ts    # changed: pass raw string when not JSON; send string bodies as is
phantom-handset/test/
  hooks.routes.test.ts       # curl-style examples
  hooks.auth.pbt.test.ts     # property: secret
  form-body.pbt.test.ts      # property: round trip
  hooks.sms.pbt.test.ts      # property: one fetch per message
  hooks.ussd.pbt.test.ts     # property: CON/END and cap
  hooks.privacy.pbt.test.ts  # property: logs
  support/no-network.ts      # setup: throwing global fetch
.env.example  README.md
```

## Components and interfaces

### 1. `form-body.ts` (Req 4)

```ts
export function parseFormBody(raw: string): Record<string, string>;
```

Uses `new URLSearchParams(raw)` (built in, no dependency) and `Object.fromEntries` (last value wins). Pure. `handler.ts` calls `normaliseBody(body: unknown): unknown`: a string that starts with `{` is parsed as JSON; any other string goes to `parseFormBody`; an object is passed through; anything else is passed through and the adapter's zod rejects it.

### 2. `handler.ts` changes (Req 1, 10)

- `HandlerRequest.body` stays `unknown` (now documented: object or raw string).
- `HandlerResponse.body` stays `unknown`. A string body is sent as is by the wrappers; the response carries `content-type: text/plain; charset=utf-8`. Object bodies are unchanged. Existing tests and routes are unaffected.
- New routes: `/^\/hook\/(sms|ussd)\/([^/]+)$/`. Non-POST gives 405. `appId` is URL-decoded like the web route; a decode error gives 404.
- New optional `HandlerDeps.hooks?: HookDeps`. When `hooks` is undefined, the hook routes answer 503 `{ error: { code: 'UNAVAILABLE', message: 'Not available.' } }`.

### 3. `hooks.ts` (Req 2, 3, 5, 6, 9)

```ts
export interface HookDeps {
  sms: SmsAdapter;           // real adapter, fetch injectable
  ussd: UssdAdapter;
  apps: ReadonlyMap<string, HandlerApp>;   // the hook app set (see "Two app sets")
  logger: SafeLogger;
  newId: () => string;
}
export async function handleHook(kind: 'sms' | 'ussd', appId: string, req: HandlerRequest, deps: HookDeps): Promise<HandlerResponse>;
```

Order of steps (fail closed, cheapest first):

1. Adapter `parseWebhook({ body, query, headers })` runs first. `UNAUTHORIZED` gives 401 (log `HOOK_REJECTED`, no value). This is requirement 2.4: the secret is checked before the app lookup. Because the adapter checks the secret before the body, a bad secret never reaches zod.
2. Unknown `appId` gives 404 (`UNKNOWN_APP`). Known gives the processor.
3. `INVALID_PAYLOAD` gives 400. (Order inside the adapter: secret, then body. The app lookup sits between a good secret and the body result, so the handler computes the adapter result first, then reports 404 before 400.)
4. Assign `messageId = deps.newId()`, set `inbound.messageId` if the adapter did not set one. Log `HOOK_SMS_INBOUND` or `HOOK_USSD_INBOUND` with id, masked number and length.
5. `out = await app.processor.process(inbound)`.
6. SMS: `for (m of out) result = await deps.sms.send({ to: inbound.from, text: m.text })`. Log `HOOK_REPLIED` with id, count, total length, and the count of failed sends. Respond `200` with an empty string body and `text/plain`.
7. USSD: take the first message. If there is none, use `{ text: <short try-again copy>, endSession: true }`. Build with `deps.ussd.send(...)`, then `responseText`. If `send` returns `ok: false` (screen too long), respond `END ` plus the try-again copy. Respond `200`, `text/plain`.
8. Any thrown error gives `END`/empty with a 500 JSON error for SMS and `END Something went wrong. Try again.` for USSD. No stack trace.

The recipient is always `inbound.from`. The hook code has no other path to `send`, which is how Req 5.2 holds.

### Two app sets

`getApps({ store, clock, sms })` builds both apps with the given `sms`. The handset set keeps `RecordingSms` (Req 8.2). The hook set is built with the real `SmsAdapter` for Blackout Line. Both sets share the same `store`, `clock`, `session` and `rateLimiter` in `createDeps`, so a user's data is the same on every channel and the rate limit counts every channel. Oja Ghost is built once per set but is given no `sms` (Req 8.4). To avoid two Oja Ghost instances with separate caches, `createDeps` builds the processors in a small helper `buildProcessors(apps)` and calls it twice.

### 4. `wire.ts` changes (Req 8, 10, 11)

```ts
export interface SharedDeps { /* existing */ fetch?: typeof fetch; }
```

- Read `WEBHOOK_SECRET`, `AT_USERNAME`, `AT_API_KEY`, `AT_SHORTCODE` from `env`.
- Create `new SmsAdapter({ username, apiKey, shortcode, webhookSecret, fetch: shared.fetch })` and `new UssdAdapter({ webhookSecret })`.
- **Sandbox guard:** if `AT_USERNAME !== 'sandbox'`, `hooks` is left undefined (routes answer 503). This is the code form of "sandbox only"; see Decision 2.
- Log one start-up line with the app ids and the USSD codes (from `USSD_CODE_*`, defaults `*384#`, `*385#`). It never logs the secret or key.

### 5. Wrappers (Req 10)

`node-listener.ts` (Kiro's file): read the body as before. Try `JSON.parse`; on failure pass the raw string (the existing 8 KB cap still applies). When `out.body` is a string, send it as is with the response's `content-type`; otherwise `JSON.stringify`.

#### Request for Claude Code (`infra/lambda.ts`, not edited by Kiro)

Two small changes, then redeploy:

1. `parseBody`: when `JSON.parse` fails, return the decoded text instead of `undefined`. (AT sends `application/x-www-form-urlencoded`.)
2. When `typeof res.body === 'string'`, return it as `body` unchanged instead of `JSON.stringify(res.body)`. Keep `res.headers` (it carries `content-type: text/plain`).
3. Pass `WEBHOOK_SECRET`, `AT_USERNAME`, `AT_API_KEY`, `AT_SHORTCODE` (and optionally `USSD_CODE_OJA_GHOST`, `USSD_CODE_BLACKOUT_LINE`) into the function environment. Do not log the event's `rawQueryString`.
4. If a Function URL access log or CloudFront sits in front, make sure the query string is not logged (the secret is in it).

Until this is done, the hooks work locally and in tests, but the deployed URL would answer 400 to every real AT form post.

## Data and error mapping

| Situation | Status | Body |
|---|---|---|
| Wrong method | 405 | JSON error |
| Hooks not configured (non-sandbox username) | 503 | JSON error "Not available." |
| Missing or wrong secret, or no `WEBHOOK_SECRET` | 401 | JSON error "Request rejected." |
| Good secret, unknown app | 404 | JSON error "That app is not available." |
| Good secret, bad or missing payload | 400 | JSON error "Invalid request." |
| SMS processed | 200 | empty |
| USSD processed | 200 | `CON ...` or `END ...` |
| Unexpected error | 500 | JSON (SMS) or `END Something went wrong. Try again.` (USSD) |

User-facing text: the USSD fallback strings come from one constant in `hooks.ts`, are GSM-7, and are shorter than `LIMITS.ussd` limits (checked by a test).

## Correctness properties (PBT)

All with fast-check, `numRuns` raised under `pnpm test:pbt`. Every test uses `MemoryStore`, `TestClock`, a Fake_Fetch, and a global `fetch` that throws.

- **P1 (Req 2.5)** For any string `s` not equal to the configured secret and any payload, the response is 401, the processor spy is not called, and the Fake_Fetch has zero calls. For the configured secret and a valid payload, the status is not 401.
- **P2 (Req 4.3)** For any record of arbitrary strings, `parseFormBody(new URLSearchParams(r).toString())` equals `r`.
- **P3 (Req 5.4)** For any valid SMS payload and a stub processor that returns `n` messages (0 to 3), the Fake_Fetch is called exactly `n` times, each to the sandbox URL, and each `to` equals `from`.
- **P4 (Req 6.4)** For any valid USSD payload and any stub processor output (including empty, endSession on and off, text up to the hard cap), the body starts with `CON ` or `END `, its length is at most `screenHardCap + 4`, and the content type is `text/plain`.
- **P5 (Req 9.2)** For any secret, phone number, and message text, a recording `SafeLogger` sees no event whose JSON contains the secret, the message text (when longer than 3 characters), or the unmasked number.
- **P6 (Req 11.2)** Across P1 to P5, the throwing global `fetch` is never called.

A counterexample that fast-check finds is kept as a named regression example with its seed or shrunk input. Examples written from reasoning are called edge cases and say so in the comment (`tech.md`, "Name tests honestly").

## Example tests (curl-style)

For each of `/hook/sms/oja-ghost`, `/hook/ussd/oja-ghost`, `/hook/sms/blackout-line`, `/hook/ussd/blackout-line`: good secret (200, expected body), bad secret (401), missing secret (401), wrong app (404), bad payload (400), GET (405). Plus: form body and JSON body both work; STOP over SMS stops further replies; Blackout Line family invite uses the Fake_Fetch (sandbox URL) and the handset route still uses `RecordingSms`; a non-`sandbox` username gives 503; Oja Ghost never receives `sms`.

## Security notes

- The secret is in the URL query, per `tech.md`. It is never logged by this code. The wrapper's own access logs and any proxy are outside this spec (README says so).
- The adapter compares SHA-256 digests with `timingSafeEqual`, so length does not leak.
- Rate limits are per phone number in the kit and apply to all channels. The hook adds no per-IP limit. Per-IP limiting is left to deployment.
- The sandbox guard stops the deployment from reaching the live AT API by accident.

## Decisions for the owner

None blocks the spec. Each has a default that the tasks use.

1. **Hono or the pure handler.** `tech.md` lists Hono, but it is not installed and the Lambda wrapper calls the pure handler. (a) Keep the pure handler (no dependency, one routing style). (b) Add `hono` and move all routes. **Recommend (a).** If you choose (b), I need your approval to add `hono` and a larger task list, and `infra/lambda.ts` would change too.
2. **Sandbox guard.** (a) Fail closed with 503 unless `AT_USERNAME` is `sandbox` (recommended; matches "sandbox only"). (b) Allow live. This would let a deployment message real phones, so I would want a separate approval and an extra flag.
3. **Order of 401 and 404.** Default: secret first, so unauthenticated callers cannot probe app ids. The handoff says "an unknown app gives a short 404", and that still holds for authenticated calls.
4. **New env var names.** `USSD_CODE_OJA_GHOST` and `USSD_CODE_BLACKOUT_LINE`, used for docs and the start-up log only. Say if you want other names or none.
5. **Claude Code changes.** `infra/lambda.ts` needs the changes in "Request for Claude Code" before the deployed URL works with real AT form posts. Please pass this on. I do not edit `infra/`.
6. **USSD empty reply text.** "Too many messages. Wait and try again." is a draft, in the same words as the kit's rate-limit text. Confirm or change.
