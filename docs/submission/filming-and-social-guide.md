<!--
Guide by Claude Code, 2026-11-29. Companion to video-script.md and social-post.md.
-->

# How to film the video and write the social post

## Part 1: The video (target 2:50, hard limit 3:00)

### What you need
- Your Mac, a phone to film with (any smartphone camera is fine), the feature phone from the market or any feature phone as a prop, a quiet room, and a free editor (iMovie or CapCut).
- No music with a copyright. Use silence, sounds you record, or a track from a library whose licence lets you post it on YouTube. Note the licence in the description.

### Order of work (about 4 hours total)
1. **Record the screen first** (1 hour). Press `Cmd+Shift+5` on the Mac, choose "Record Selected Portion", and tick "Show Mouse Clicks". Use a window size near 1280 by 720 and set the browser zoom to 110%. Each recording should be 20 to 40 seconds with no mistakes; record each one twice and keep the better take.
   - **Shot A, live URL, split view.** Open `https://d80movkh888as.cloudfront.net/?view=split` in a **private/incognito window** (proves "no setup"). Click Try it. Switch to Oja Ghost, open Messages, then Write message. Send three messages: `how much does bola owe`, `price rice mile12`, `Bola owes me 5000`. Keep the trace panel visible. If typing on the handset keypad is clumsy on camera, use the scripted replay (`?mode=scripted&view=split`, Start autoplay): it types itself.
   - **Shot B, Blackout Line** (after batch 2 is verified and swapped into the handset): a demo ZIP, SHELTER, then SIMULATE so the marker shows on every reply.
   - **Shot C, Kiro IDE.** Open the four spec folders; show requirements, design and tasks for one spec; show `.kiro/steering/`. Scroll slowly.
   - **Shot D, the counterexample.** Open `kit/test/store.pbt.test.ts` at the regression comment (line 111), then in the terminal run `FC_NUM_RUNS=5000 corepack pnpm test:pbt` and film it going green.
   - **Shot E, the repo.** The GitHub page for the repo, the MIT licence badge, and the `apps/` folder showing `oja-ghost` and `blackout-line` side by side.
2. **Film the real-world clips** (45 minutes), in daylight. With your phone camera:
   - The feature phone on a counter, held in hand, a button press, the screen close-up. Steady, 8 to 10 seconds each, horizontal.
   - A market or street scene for the close. Do not film identifiable faces without permission.
   - **Be honest about what the phone shows.** Without a live telco run, the feature phone is a prop. The honest on-screen caption is "The kind of phone this is for" and the app clip comes from the browser handset. Do not edit a message onto the real phone's screen.
3. **Record the voiceover** (45 minutes). Use the Mac's QuickTime (File, New Audio Recording) in a closet or a room with soft furniture. Read the lines in `video-script.md` in your own words; keep each line under 4 seconds. Record each line twice.
4. **Edit** (1.5 hours). Put the voiceover down first, then cut the pictures to it. Add the on-screen captions from the script (white text, a dark bar, at least 24 pt so it reads on a phone). Keep the total under 2:55. Export 1080p.
5. **Upload.** YouTube, visibility **Public**, title "Ghost Line Kit: AI agents for any phone (Kiroween 2026)". In the description: repo link, live URL, "Built for Kiroween 2026", any music licence. Open the link in an incognito window before you paste it into Devpost.

### Beats you must not fake
- A real SMS arriving on a real phone, unless it truly did. (We chose sandbox only for Africa's Talking, so the real-phone clip is a prop shot.)
- Live weather data. Blackout Line currently runs on labelled fictional fixtures.
- That the property tests found the `N1,500` split. They found a nested negative zero (see the script).

### Optional: the Africa's Talking sandbox for the video
You chose sandbox only. The sandbox does not reach real phones; it has an on-screen simulator (a web phone). To use it you need:
1. In your Africa's Talking account, switch to the **Sandbox** app and create an API key (Settings, API Key). Username is `sandbox`.
2. Put `AT_USERNAME=sandbox` and `AT_API_KEY=<your sandbox key>` in `ghost-line-kit/.env` (gitignored) **yourself**. I will not take values from your StreetGuard `.env`.
3. We would also need a public webhook route for SMS and USSD on the deployed Lambda. It is not built yet (it would be a Kiro task). If you want this, say so and I will write the handoff note; if time is short, skip it. The browser handset already shows the same flows, labelled as a demo.

## Part 2: The social post

### Rules (from the Devpost checklist)
- The post must **start with** `#KiroweenHackathon26`.
- It must be public, from your own account, and include the repo or live link.
- It must contain the insight in your own words. The draft in `social-post.md` keeps a `[YOUR OWN WORDS]` slot for that. Do not paste a model's sentence into it.

### How to find your insight (10 minutes)
Answer these on paper, out loud, quickly. The best answer is usually the one that surprised you:
1. What did you believe about AI agents or building with Kiro on Nov 12 that you no longer believe?
2. What was the moment the project stopped being a hackathon idea and felt real (for example the first time the handset answered, or seeing the live URL work)?
3. Which rule did you refuse to bend (for example "alerts lead with the action", "nobody gets messaged without saying yes"), and why?
4. What would you tell a trader in a Lagos market about this in one sentence?

Pick one answer, write it in two sentences at most, in the words you would use talking to a friend. Short beats polished.

### Where to post and how
- X (Twitter) or LinkedIn, whichever you use. Attach one image: the split-view screenshot or the phone with the LCD menu.
- Put the live URL and repo link at the end, as the draft does.
- After posting, copy the post's URL into the Devpost field.

### Checklist before you post
- First characters are `#KiroweenHackathon26`.
- Your insight sentence is yours.
- Every claim is true today: do not say "live weather data", "real SMS" or "winning" anything.
- Link opens in an incognito window.

## Part 3: Order of the final days (for your own planning)

| Day | You | Me |
|---|---|---|
| Sun Nov 29 | Dictate your kiro-log entries from `kiro-log-draft.md`; sandbox key if you want it | Blackout Line verification, handset swap, redeploy |
| Mon Nov 30 | Review the UI changes; screen recordings (shots A to E) | Hooks, agent, MCP via Kiro; UI polish via Kiro |
| Tue Dec 1 | Real-world clips and voiceover | Final deploy, `/verify`, README, update the write-up with real hook/agent/MCP facts |
| Wed Dec 2 | Edit, upload, social post, blog on DEV | Fill every `[UPDATE]` in the drafts, final checks |
| Thu Dec 3 | Submit on Devpost with a buffer | Test every link in an incognito window |
