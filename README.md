# Ghost Line Kit

**Any phone, any outage, no one left behind.** Ghost Line Kit is an open-source skeleton for building AI agents that work over SMS and USSD on any phone, including a $10 feature phone with no internet.

> Built for **Kiroween 2026**, Skeleton Crew category. MIT licence.

**Try it now, no setup, no SIM:** https://d80movkh888as.cloudfront.net/ (open `/?view=split` to see the agent's reasoning beside the phone).

## What is real and what is demo

- **Real:** the kit (SMS splitting, USSD menus, sessions, STOP and DELETE, rate limits, store, agent core), both apps, the browser handset, the AWS deployment (Lambda, DynamoDB, S3 and CloudFront), and Africa's Talking **sandbox** SMS and USSD routes that are tested offline.
- **Demo, and labelled as demo on screen:** all seed data (prices, debts, shelters), and Blackout Line's alerts, which run on fictional fixtures. No real weather feed is wired and no real phone is messaged.
- **Not done:** a run on a physical phone, a production weather fetcher, the Night Shift Kiro Crew app (cut; `crew-app/night-shift/` is a placeholder).

## Built with Kiro

Six specs in `.kiro/specs/` (82 requirements), steering in `.kiro/steering/`, seven hook files in `.kiro/hooks/` and two read-only custom agents in `.kiro/agents/`. Kiro wrote the specs and all feature code; Claude Code did setup, CI, deploy scripts, verification and docs, and every step is in `docs/claude-code-log.md`. The honest account is in `docs/submission/kiro-writeup.md`.

## Structure

```
.kiro/                 specs, hooks, steering, agents
kit/                   @ghostline/kit: the skeleton (channels, sessions, formatting, agent core, store)
apps/oja-ghost/        App 1: Lagos market trader assistant
apps/blackout-line/    App 2: global disaster-mode line
phantom-handset/       browser feature-phone emulator and the API (try everything here, no SIM needed)
infra/                 AWS deploy and teardown scripts, Lambda entry
crew-app/night-shift/  placeholder only (not built)
docs/                  plan, logs, submission drafts
```

## How to run

Requires Node 20+ and pnpm (via `corepack enable pnpm`).

```bash
pnpm install
pnpm dev          # Phantom Handset at http://localhost:5173
pnpm test         # all tests
pnpm test:pbt     # property-based tests only, with more runs
pnpm typecheck
pnpm build
```

Copy `.env.example` to `.env` for Africa's Talking sandbox and AWS settings. Never commit `.env`.

## Phantom Handset (try it with no SIM)

The Phantom Handset is a browser feature phone: dial USSD codes, send and receive SMS, and switch between Oja Ghost and Blackout Line. A split view shows the agent's reasoning and tool calls next to the phone. Everything on the page is labelled as a demo. It sends nothing to a real phone number.

**Run it**

```bash
pnpm install
pnpm dev          # open http://localhost:5173 (use "localhost", not 127.0.0.1)
```

`pnpm dev` starts the page and the demo API on one port. The browser app never imports the kit at runtime. It talks to `POST /api/web/:appId` with `{ from, text, sessionId?, channel? }`, the kit's `WebAdapter` payload.

| URL | What you get |
|---|---|
| `/` | Live mode: replies come from the demo server (the real kit pipeline). |
| `/?mode=scripted` | Scripted mode: replays recorded conversations. No network and no Bedrock needed. Use this for demos and videos. |
| `/?view=split` | Split view: the phone and the agent trace side by side. Also toggled with the Split view button or F4. |
| `/?mode=scripted&view=split` | Both. Press Start autoplay to watch a scripted conversation type itself. |

Live mode shows "Something went wrong. Try again." if the demo server is not reachable. Use the Scripted mode button, or add `?mode=scripted`.

**Try this**

- Press the green Call key after dialling `*384#` (Oja Ghost) or `*385#` (Blackout Line), then choose menu options. These are demo codes for the handset, not codes registered with any telco.
- Open Messages, then Write message, and send `prices`, `help`, `MORE`, `STOP`, `START` or `DELETE`.

**Keyboard**

| Keys | Action |
|---|---|
| `0`-`9`, `*`, `#` | Keypad key |
| Enter | Call, or the middle soft key |
| Escape | End |
| Backspace | Clear |
| Arrow keys | Navigation key |
| F1 / F2 | Left / right soft key |
| F4 | Toggle split view |
| `?` | Keyboard help |

Exceptions: Enter or Space on a focused button presses that button. On the Write screen the keyboard types characters directly (the on-screen keys use multi-tap, and some symbols are not accepted).

**Standalone server**

```bash
pnpm --filter phantom-handset serve   # builds server/main.ts, then runs it on 127.0.0.1:8787
```

The server is a pure request handler (`phantom-handset/server/handler.ts`) wrapped by a small `node:http` listener, using only the public `@ghostline/kit` API, so it can later be wrapped as a Lambda handler. It serves the real Oja Ghost and Blackout Line apps.

| Variable | Default | Purpose |
|---|---|---|
| `HOST` | `127.0.0.1` | Bind address. |
| `PORT` | `8787` | Port. |
| `HANDSET_ACCESS_TOKEN` | unset | Required when `HOST` is not loopback. The server refuses to start without it. The browser sends it as `Authorization: Bearer`, read from `#token=...` in the page URL (kept in memory only). |
| `HANDSET_ALLOWED_ORIGIN` | unset | Adds CORS headers for that one origin. |
| `HANDSET_LLM` | `scripted` | `scripted` (offline keyword stand-in) or `bedrock` (also needs `BEDROCK_MODEL_ID`). |
| `HANDSET_STORE` | `memory` | `memory` or `dynamo` (also needs `DYNAMO_TABLE_NAME`). |
| `HANDSET_TRACE` | `on` | `off` turns trace collection off. |

The web endpoint is for demos only. It accepts only a fake sender number (`+2340` followed by 9 digits), has no telco authentication, and must not expose private data. Each browser makes its own random fake number and keeps it in `localStorage`, so visitors do not share a debt book or a conversation. Scripted replays always use the built-in fake number they were recorded with. The sample debt book in Oja Ghost belongs to that built-in number, so a visitor's own book starts empty. Put it behind the access token, or keep it on localhost.

## Blackout Line (disaster-mode line)
Blackout Line works over SMS and USSD on any phone. USSD code `*385#`, short code `38500` (demo codes, not registered with any telco). It is **not a replacement for emergency services**: call 911 in an emergency, and follow official instructions.

| Send | You get |
|---|---|
| a 5-digit US ZIP (or `ALERTS 77002`) | active official alerts for that place: what to do first, then the source, then the details. `NEXT` shows more. |
| `SHELTER` | the nearest listed shelter, from a **fictional demo list** |
| `OK` | an "I'm OK" text to your family list |
| `HELP` | an "I need help" text to your family list. `HELP` always means this. Send `MENU` for options. |
| `FAMILY ADD number name`, `FAMILY LIST`, `FAMILY REMOVE n`, `FAMILY NAME yourname` | manage the family list (up to 5) |
| `SIMULATE` / `SIMULATE OFF` | a practice storm. Every reply is marked `SIMULATION ONLY`, and nothing is sent to anyone. |
| `STOP`, `DELETE` | unsubscribe, or erase your data. Both are honoured at once. |

**What is real and what is not.** Blackout Line runs on labelled fictional fixtures unless a production `fetchAlerts` is injected. The app never calls the network itself: the National Weather Service call is a function the host passes in (`createBlackoutLine({ fetchAlerts })`). Without it, the app is in demo mode, every alert says `Source: DEMO data, not live NWS.`, and no request leaves the machine. The Phantom Handset runs this way. A production `fetchAlerts` for `api.weather.gov` is not built yet. The shelter list is fictional and says so in every reply. ZIP lookup covers only 33 demo ZIPs (from the US Census 2024 gazetteer), not the whole US. A ZIP outside the table gets "not covered", never "no alerts". When a live check fails, the reply says so and never says "no alerts".

**Family messages need consent.** Adding a number sends it one invitation. Nothing else is sent until that number replies `YES`. `NO` blocks the number for everyone, and `STOP` stops all messages. Limits: 5 family members per person, 5 invitations a day per person, 2 invitations a day per number, invitations expire after 7 days, 3 `OK` and 6 `HELP` check-ins an hour. A member's `DELETE` removes their number from every list. The Phantom Handset gives Blackout Line a recording adapter that keeps messages in memory and sends nothing to any phone.

**Check-in delivery limit.** A check-in reaches each family member who said `YES` exactly once while the process keeps running, even if the same check-in repeats within 30 seconds or a send fails and is retried. It is at-least-once, not exactly-once, across a crash: if the process stops after a message is sent and before that is recorded, one member can get a second copy of the same message on a repeat. The store has no atomic update, so this is accepted for a safety message.

The NWS `User-Agent` is a generic app name with no contact details, by design.

## Africa's Talking sandbox (real SMS and USSD callbacks)
The handler serves `POST /hook/sms/:appId` and `POST /hook/ussd/:appId`. They work only when `AT_USERNAME=sandbox`, which reaches Africa's Talking's simulator, so no real phone is messaged. A live account is not supported. Otherwise the routes answer 503.

1. In `.env` (or the Lambda environment) set `AT_USERNAME=sandbox`, `AT_API_KEY` (from your sandbox) and `WEBHOOK_SECRET` (a long random value). Never commit them.
2. In the sandbox dashboard, set these callback URLs. Replace `<host>` with your deployed URL (or a tunnel to `pnpm serve`):

| Where | URL |
|---|---|
| SMS inbox callback (Oja Ghost) | `https://<host>/hook/sms/oja-ghost?secret=<WEBHOOK_SECRET>` |
| SMS inbox callback (Blackout Line) | `https://<host>/hook/sms/blackout-line?secret=<WEBHOOK_SECRET>` |
| USSD service code `*384#` (placeholder) | `https://<host>/hook/ussd/oja-ghost?secret=<WEBHOOK_SECRET>` |
| USSD service code `*385#` (placeholder) | `https://<host>/hook/ussd/blackout-line?secret=<WEBHOOK_SECRET>` |

3. Open the sandbox simulator, dial the code or send an SMS, and read the reply.
4. Try it with curl (the secret below is a placeholder): `curl -X POST 'http://127.0.0.1:8787/hook/ussd/oja-ghost?secret=YOUR_SECRET' -d 'sessionId=s1' -d 'serviceCode=*384#' -d 'phoneNumber=+2348012345678' -d 'text='` returns `CON ...`.

The callback URL contains the secret. Keep the URL private, and make sure any proxy or access log hides the query string. The two codes are placeholders until registered; the URL picks the app, not the code. Rate limits, `STOP` and `DELETE` work as on every channel, and replies go only to the sender.

## Built with Kiro

TODO: specs, hooks, steering, custom agents, MCP, property-based tests and Kiro Crew, with links.

## License

MIT. See [LICENSE](LICENSE).
