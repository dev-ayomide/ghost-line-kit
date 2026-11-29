# Handoff to Kiro

Feature work Claude Code found that Kiro should build. Format: spec, task, what, why.


- spec: kit-core, task 2.4 (cleanup): `kit/src/format/menu.ts` imports `'../limits'` without the `.js` extension, unlike split.ts and reply.ts. Make it consistent. Why: style consistency; found by Claude Code during group 2 verification (2026-11-18).

## 2026-11-21: Oja Ghost parser misroutes "how much does bola owe" (spec: oja-ghost, task 7.1 / 7.2)
Found by driving the real app through the handset server. Message `how much does bola owe` is classified as `price` and replies "I do not know that item". It should read the debtor balance (the `book`/ledger query path). Likely cause: a `how much` pattern in `parse.ts` that wins over the balance query. Please fix in `parse.ts`, add an example test in `parse.test.ts` (task 7.2 is optional, but add this case and a few phrasing variants: "how much bola owe me", "bola balance", "wetin bola owe"), and re-check the order of patterns.
Also worth a look: `price of garri` with no market replies "I do not know that market"; consider asking which market or defaulting to a nearby one, since this is the demo's first message.

## 2026-11-29: Phantom Handset should use a per-visitor fake number (spec: phantom-handset, handset-config / state)
On the public live URL every visitor sends from the same fake number `+2340000005678`, so all judges share one debt book and one conversation state. Please generate a random fake sender per browser (inside the allowed `+2340` plus 9 digits range, kept in `sessionStorage` or `localStorage`, shown masked on screen as today) and make the scripted replays unaffected. Add a test. The server side already accepts any number in that range.
