<!--
Written by Claude Code, 2026-11-30. Replaces the market-footage plan in video-script.md. No filming outside your Mac.
Target 2:40, hard limit 2:55 (Devpost only reviews the first 3:00). Every claim below is true today; do not add claims.
-->

# Video: three screen clips, your voice

You record three clips with the Mac's built-in recorder, talking while you click. Read the lines in your own words; the lines are a guide, not a contract. Keep every fact. Then give me the three files and I join them, add captions and export one 1080p file for YouTube.

## Setup (10 minutes)
1. Close notifications (turn on Do Not Disturb). Browser zoom 110%.
2. QuickTime Player, File, **New Screen Recording**. Click the small arrow next to the red button: Microphone = MacBook Pro Microphone, tick **Show Mouse Clicks in Recording**. Click the screen to record the whole screen, then record.
3. Stop with the menu-bar stop button, then File, Save. Save the three clips in `~/Movies/ghostline-clips/` named `A-site.mov`, `B-kiro.mov`, `C-tests.mov`.
4. Quiet room, phone on silent. Record each clip twice, keep the better one.

## Clip A: the apps (about 1:25)
Open the live site in a **private window**: https://d80movkh888as.cloudfront.net/?view=split

| Do this on screen | Say (about) |
|---|---|
| Landing page, the little phone demo playing | "Hi, I'm Ayomide. Millions of people only have a basic phone, with no internet and no apps. In a storm or a blackout, that includes everyone. Ghost Line Kit is a toolkit that lets an AI assistant answer on plain SMS and USSD." |
| Click **Try it yourself**. Point at the phone and the right-hand panel | "This is the Phantom Handset, a feature phone in your browser, no SIM needed. On the right you can see what the agent is doing, in plain words." |
| Oja Ghost is selected. Click the chip **price rice mile12**, wait for the reply | "The first app is Oja Ghost, for market traders in Lagos. I ask the price of rice at Mile 12, and it answers from reports by other traders." |
| Click **Bola owes me 5000**, then **how much does bola owe** | "I tell it a customer owes me five thousand naira, and it keeps a debt book. Ask how much Bola owes, and it knows. It understands English and Pidgin. All the data here is demo data, and the app says so." |
| Switch to **Blackout Line** with the app switcher. Send **77002**, then **SHELTER**, then **SIMULATE** | "The second app uses the same kit. Blackout Line is for disasters. Send a ZIP code and you get the official alert with the action first, then the source. It can find a shelter and message family, but only people who have replied YES. These alerts are demo fixtures, labelled as such, and simulation mode marks every reply." |

## Clip B: how I used Kiro (about 0:55)
Open Kiro. Show these, slowly:

| Do this on screen | Say (about) |
|---|---|
| File tree, open `.kiro/specs` showing six folders, then open one `requirements.md` | "I built this with Kiro in spec mode. Six specs. Each one has requirements, a design and tasks, and I reviewed each before any code was written." |
| Open `.kiro/steering` | "Steering files set the rules up front: emergency messages lead with the action, no jokes, and never log a full phone number." |
| Open `.kiro/hooks` then `.kiro/agents/spec-auditor.md` | "There are hooks that run on save, and two custom agents. The Spec Auditor checked a spec and found three safety behaviours with no tests. Kiro then wrote those tests." |

## Clip C: the tests (about 0:30)
Open `kit/test/store.pbt.test.ts` around line 111 (the comment about negative zero). Then in the Terminal: `corepack pnpm test`.

| Do this on screen | Say (about) |
|---|---|
| The test file at the comment | "Kiro also wrote property-based tests with fast-check. Fast-check found a real bug: a negative zero inside an array broke our storage contract. It's a small bug, but real, and it's kept as a named regression test." |
| Terminal: the full test run finishing green | "Over 880 tests pass, and the same checks run in CI on every push." |

## Closing line (record at the end of clip C)
"To be clear about who did what: I directed the work and made the decisions. Claude Code did setup, deployment and checking, and typed my prompts into Kiro. Kiro wrote the specs and the code. It's live, open source and MIT licensed. Next step is a pilot with real traders. Any phone, any outage, no one left behind."

## Captions I will add
- "Demo data, labelled" (Oja Ghost and Blackout Line)
- "Same kit. Two apps."
- "6 specs, 82 requirements, 880+ tests"
- "Built for Kiroween 2026 with Kiro"
- Last frame: the live URL and the GitHub URL

## Do not say or show
- That a real SMS reached a real phone (it did not).
- That Blackout Line uses live weather (it uses labelled fictional alerts).
- That property tests found an amount being split across messages (they did not; the real find is the negative zero).
- Your `.env`, any API key, or the Africa's Talking page with the secret in it.
- Any music you do not own.

## After you record
Tell me "clips are ready". I will: join A, B and C, add the captions, check the length is under 3:00, and export `ghostline-demo.mp4`. You upload it to YouTube (Public or Unlisted), title "Ghost Line Kit: AI agents for any phone (Kiroween 2026)", description with the repo and live links.
