---
inclusion: always
---

# Tech stack and conventions

## Stack
- Language: TypeScript (strict) everywhere. Node 20+.
- Monorepo: pnpm workspaces (`kit`, `apps/*`, `phantom-handset`).
- HTTP: Hono (small, fast, easy to run on Node or AWS Lambda).
- Validation: zod for all inbound webhooks and agent tool inputs.
- Tests: vitest for unit tests and fast-check for property-based tests (PBT). Every kit module that formats, splits or stores data must have properties, not just examples.
- AI: Amazon Bedrock, behind a single `LlmProvider` interface in the kit so other providers can be swapped in. Never call a model SDK directly from an app.
- AWS SDK v3 (approved): `@aws-sdk/client-bedrock-runtime` (Bedrock Converse API) and `@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb` (DynamoDB). Imported only inside implementation files, never in interfaces.
- Telco: Africa's Talking (SMS + USSD) through a `ChannelAdapter` interface. Use the sandbox in development. A `web` adapter powers the Phantom Handset. Webhook auth: secret token in callback URL query string (`WEBHOOK_SECRET` from `.env`), compared in constant time; optional IP allowlisting left to deployment.
- Storage: a `Store` interface with an in-memory version for tests and a DynamoDB version for production.
- Frontend (Phantom Handset + landing page): Vite + React + TypeScript. No heavy UI libraries; hand-built CSS for the retro phone look.
- Deploy: AWS (App Runner or Lambda for the API, S3 + CloudFront or Amplify for the web). Use a single `.env.example`; never commit secrets.

## Code rules
- Apps may import only from `@ghostline/kit`, never from kit internals (`kit/src/...`). A hook enforces this.
- Prefer pure functions for formatting, splitting, menus and ledger maths, so property tests can cover them.
- Every channel limit lives in one place: `kit/src/limits.ts`.
- Errors shown to end users are short and actionable ("Try again. Send HELP for options."). Never send stack traces or internal IDs.
- Keep dependencies few. Ask before adding one.
- Approved AWS SDK v3 packages (2026-11-14): `@aws-sdk/client-bedrock-runtime` (BedrockProvider), `@aws-sdk/client-dynamodb` and `@aws-sdk/lib-dynamodb` (DynamoStore). Import them only inside those implementation files.
- Approved dev dependency (2026-11-18): `@types/node` for `kit` (types for `crypto`, `process.env`, `fetch`). Type-only.
- Approved dev dependency (2026-11-19): `@types/node` for `phantom-handset` (server types only). Type-only.
- Approved dependency (2026-11-19): `zod` (same range as `kit`) for `phantom-handset`, used only in `phantom-handset/server/stand-in.ts`. Never imported from `phantom-handset/src`.
- Approved dependency (2026-11-19): `zod` (same range as `kit`) for `apps/oja-ghost`, used for tool input schemas only.
- Approved dependency (2026-11-21): `zod` (same range as `kit`) for `apps/blackout-line`, used for tool input schemas and the NWS response shape only.
- Approved kit-core amendment (2026-11-19): export `isSubscribed(store, phoneNumber)` from the kit public API so apps can respect STOP.
- Approved kit-core amendments (2026-11-21, Blackout Line K1 and K2): (K1) export `hasStopped(store, phoneNumber)` and make `STOP` from a number with no user record write `{ subscribed: false }`; (K2) add an optional `errorCopy` to `MessageProcessorConfig`, with defaults unchanged. Each needs a kit test and must not change behaviour for existing apps.

## Testing
- `pnpm test` runs everything. `pnpm test:pbt` runs only the property tests, with more runs.
- When a property test finds a counterexample, keep it as a named regression example in the test file, with a comment saying what bug it found. This record is evidence for the hackathon write-up.
- Name tests honestly. Only a counterexample that fast-check actually found is called a regression example, and its comment records the bug and the seed or the shrunk input. A fixed example written from reasoning, or found by reading code, is called an edge case, and its comment says it was not found by a property test. This keeps the write-up's evidence true.
