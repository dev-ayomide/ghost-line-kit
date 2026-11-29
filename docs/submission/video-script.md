<!--
DRAFT by Claude Code, 2026-11-29. Target length 2:50, hard limit 2:55 (Devpost limit 3:00).
No copyrighted music: use silence, ambient phone/market sound you record yourself, or a track from a royalty-free library you have the licence for.
Deviation from docs/PLAN.md: the plan's 1:20 beat says "PBT catches the N1,500 split bug". The repo has no record of fast-check finding that,
so this script uses the real counterexample from kit/test/store.pbt.test.ts (nested negative zero). Do not claim the split bug.
[YOU FILM] = needs a clip only you can shoot. [IF BUILT] = cut the beat if the feature is not finished.
-->

# Video script (2:50)

| Time | Beat | Picture | Voiceover | On-screen caption |
|---|---|---|---|---|
| 0:00 to 0:12 | Cold open | [YOU FILM] A cheap feature phone on a market stall counter buzzes. Close-up of the screen. | (silence, then the phone's own buzz) | "A $10 phone. No internet." |
| 0:12 to 0:30 | The problem | Phone in hand, then a smartphone with "No signal / no data". Quick cuts, no stock music. | "Most AI agents need a browser. Millions of people still live on SMS and USSD, and in a storm or an outage, so does everyone else." | "Ghost Line Kit. Any phone, any outage, no one left behind." |
| 0:30 to 1:05 | Oja Ghost, live | Screen recording of the Phantom Handset at the live URL, split view on: send "how much does bola owe", then "price rice mile12", then "Bola owes me 5000". The trace panel shows reasoning, tool call, result. Optional [YOU FILM]: the same text arriving on the real phone. | "Oja Ghost helps a Lagos trader check prices, keep a debt book and get reminders, in English or Pidgin. Everything here is demo data, and the app says so." | "Oja Ghost: prices, debt book, reminders" and "Demo data, labelled" |
| 1:05 to 1:25 | Same skeleton, different afterlife | Show `apps/blackout-line` and `apps/oja-ghost` folders side by side, then the handset switching apps with the menu. Type a demo ZIP, show the alert: action first, then source. [IF BUILT: wire to the real handset swap.] | "The second app uses the same kit. Blackout Line gives weather alerts by ZIP, action first, source always, and a family check-in that only reaches people who said yes." | "Same skeleton. Different afterlife." and "Demo and simulation are always labelled" |
| 1:25 to 2:10 | Kiro depth | (a) Kiro IDE showing a spec: requirements, design, tasks for `blackout-line`. (b) `kit/test/store.pbt.test.ts` open at the regression comment, then the terminal: `FC_NUM_RUNS=5000 pnpm test:pbt` going green. (c) `.kiro/steering/` file list. (d) [IF BUILT] a hook firing, and the Crew approval gate stopping a broadcast. | "We built every feature with Kiro's spec mode: requirements, design, then tasks, with a review at each step. The specs include property tests. Fast-check once found a nested negative zero, the input minus zero inside an array, that broke our store contract. A small bug, caught and kept as a regression test. Steering files fixed the emergency copy rules and the privacy rules before any code existed." | "Specs first: 4 specs, 59 requirements" (update the number if specs change) and "fast-check counterexample: [\"a\", [], {\"\": -0}]" and "Honest note: Claude Code handled setup, CI, deploy and docs" |
| 2:10 to 2:40 | Impact and startup | Lagos market footage [YOU FILM], then the live URL loading in an incognito window. | "Ghost Line Kit is open source. Start with Lagos traders, then outage resilience anywhere. A pilot with real markets is the next step." | "Open source, MIT" and the live URL |
| 2:40 to 2:50 | Close | Handset LCD showing a menu, fade out. | "Any phone, any outage, no one left behind." | "Built for Kiroween 2026 with Kiro" |

## Shot list (what to record)

1. [YOU FILM] Feature phone on a stall, buzz (steady shot, 10 s).
2. [YOU FILM] Hand using the phone; screen close-up when a message arrives (needs a real SMS: only if the Africa's Talking sandbox is set up, otherwise skip and use the handset only).
3. Screen recording: live URL, `?view=split`, three Oja Ghost messages with the trace panel visible (1080p, browser zoom 110%).
4. Screen recording: handset switching to Blackout Line, a demo ZIP, SHELTER, and `SIMULATE` showing the marker on every reply. Use only the labelled demo data.
5. Screen recording: Kiro IDE spec views (requirements, design, tasks), steering folder, the specs' property list.
6. Screen recording: terminal with `FC_NUM_RUNS=5000 corepack pnpm test:pbt` and the store regression test open.
7. [YOU FILM] Market or street b-roll for the close (no recognisable faces without consent).
8. Screen recording: the live URL in an incognito window (proves no setup).

## Rules to keep it accurate

- Say "demo data" whenever prices, shelters or alerts appear. Do not present fixtures as live.
- Do not say Blackout Line uses live National Weather Service data unless the production fetcher is built and tested.
- Do not say the video shows a real SMS unless you filmed one.
- Keep the counterexample claim to what the file says: a nested negative zero in the Store contract.
- Record your own voiceover (Devpost judges respond better to a human voice); keep each line under 4 seconds.
