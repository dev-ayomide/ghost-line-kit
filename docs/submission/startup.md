<!--
DRAFT by Claude Code, 2026-11-29, for the "Best Startup" bonus. Claude Code does not know the founder's background or any partnerships.
Everything in [BRACKETS] must be filled in by the founder. Claims below are limited to what the repo shows. No market-size numbers are given because none were researched or sourced; add cited ones if you want them.
-->

# Startup: Ghost Line Kit

**Founder:** [YOUR NAME]
**LinkedIn:** https://www.linkedin.com/in/taiwoayomide/
**Website:** https://devayomide.vercel.app/ (live demo: https://d80movkh888as.cloudfront.net/)
**Repo:** https://github.com/dev-ayomide/ghost-line-kit (MIT)

## Founder statement

[WRITE THIS YOURSELF, 4 to 6 sentences: why you, why this problem, what you have seen first-hand in Lagos or elsewhere, and what you will do after the hackathon. Replace this placeholder; judges can tell when this part is not personal.]

## The problem

A large part of the world's phone users depend on feature phones or have no mobile data when it matters. They can still send an SMS and dial a USSD code. Software that serves them is usually a hard-coded menu with no ability to understand a question, and AI assistants assume a browser or an app.

## The market thesis

1. **Lagos traders first.** Small traders keep prices and debts in their heads or in a notebook. Oja Ghost shows the smallest useful product: a price check, a debt book and reminders on any phone, in English and Pidgin. Starting with one city and one job keeps the pilot measurable. The Pidgin copy is a draft and needs native-speaker review before a pilot.
2. **Outage resilience globally.** When networks or power fail, SMS and USSD are often what still works. Blackout Line shows the same skeleton as a disaster-mode line: official alerts with the action first, family check-ins that need consent, and a simulation mode for drills. It is a demo today and always states that it is not a replacement for emergency services.
3. **The kit is the asset.** Splitting, USSD menus, sessions, STOP and DELETE, rate limits, masked logs and tests are the hard, repeated parts. Other builders can use the kit for their own agents.

## Product status (what exists today)

- Open-source kit with property-based tests, two apps in separate folders, a browser feature-phone emulator and a live demo on AWS.
- Not yet done: a run through a real telco (Africa's Talking sandbox), live weather data for Blackout Line, a real shelter dataset, native-speaker review of the Pidgin copy. [UPDATE as these get done.]

## Pilot plan (a proposal, not a commitment)

1. **Weeks 1 to 2: sandbox and phones.** Connect the Africa's Talking sandbox, test on 3 to 5 physical feature phones, fix what the real network shows.
2. **Weeks 3 to 6: Oja Ghost with a small group of traders** in one market [NAME THE MARKET AND HOW YOU WILL RECRUIT, only if you have started talking to people]. Measure: share of traders who use it twice in a week, price reports per trader, debts recorded, reminder replies. Pay the SMS cost from a small fixed budget [BUDGET].
3. **Weeks 7 to 10: Pidgin and Yoruba copy review** with native speakers; decide on the first paid offering (for example a market association subscription) only after the usage numbers exist.
4. **In parallel: Blackout Line drills** with a school or community group using the simulation mode, and a real alert feed.

## Risks we name

- Telco access and SMS costs are real constraints; the pilot starts in a sandbox.
- Safety copy must stay conservative. The apps say they are not a replacement for emergency services.
- Consent for third-party messages (family invitations) is designed in; it must hold up in a real pilot.
