<!--
Written by Claude Code, 2026-11-30 against the Devpost form for Kiroween 2026. Copy each answer into its field.
[YOU] = only you can answer it. Everything else is checked against the repo.
-->

# Devpost form: answers, field by field

## General info
- **Project name:** Ghost Line Kit
- **Elevator pitch:** An open-source kit that lets AI agents answer on SMS and USSD, so any phone works with no internet.

## Project Story
- **About the project:** paste the whole of `docs/submission/devpost-about.md` (Markdown works). Read it once and change anything that is not how you would say it. Facts must stay.
- **Built with (tags, up to 25):** kiro, typescript, react, vite, node.js, pnpm, vitest, fast-check, zod, aws-lambda, amazon-dynamodb, amazon-s3, amazon-cloudfront, github-actions, africas-talking, ussd, sms
  (Amazon Bedrock is implemented in the kit behind an interface but the live demo does not call it, so it is not tagged.)
- **"Try it out" links:**
  1. https://d80movkh888as.cloudfront.net/ (live demo)
  2. https://github.com/dev-ayomide/ghost-line-kit (code)
  3. https://d80movkh888as.cloudfront.net/?mode=scripted&view=split (scripted demo, no network needed)

## Project Media
- **Image gallery:** upload the screenshots in `docs/submission/gallery/` (I am creating them; 3:2 ratio).
- **Demo video URL:** https://youtu.be/v_KLne1gnCM (uploaded 2026-12-01, Unlisted, 2:50, version A of the voice cleanup). Check it in an incognito window before you submit; switch to Public in YouTube Studio if you prefer.

## Additional info
- **Sponsor / Special Prizes:** choose **Best Student Project: Skeleton Crew** if you are eligible [YOU: see the student questions below]. You can also tick **Best Startup Project**, **Bonus Blog Prize** and **Social Blitz Prize** if you do those parts. Do **not** choose Best Kiro Crew App (no Crew app exists) or Ghost of Kiroween Past unless you were registered for 2025.
- **Submitter Country of Residence:** [YOU]
- **Age of majority / eligible jurisdiction:** [YOU] tick both only if true.
- **Category:** Skeleton Crew
- **Public GitHub repo URL:** https://github.com/dev-ayomide/ghost-line-kit
  (Checked: public, MIT shown in About, `.kiro/` committed with 36 files and not in `.gitignore`, two app folders `apps/oja-ghost` and `apps/blackout-line`.)
- **Working demo URL:** https://d80movkh888as.cloudfront.net/
- **Testing instructions for judges** (paste):

> No login or credentials needed. Open https://d80movkh888as.cloudfront.net/?view=split , click "Try it yourself", then tap the example chips under the phone ("price rice mile12", "how much does bola owe", "Bola owes me 5000"). Use the app switcher to move to Blackout Line and send 77002, SHELTER, then SIMULATE. The right-hand panel shows what the agent is doing. All data is labelled demo data; no real phone is messaged. For a no-network replay use https://d80movkh888as.cloudfront.net/?mode=scripted&view=split and press Start autoplay. Code: apps/oja-ghost and apps/blackout-line; kit in kit/; specs in .kiro/specs/.

- **Explain how your project meets the main technology requirement** (paste):

> Everything was built with Kiro. **Specs (spec-driven development):** six specs in `.kiro/specs/` (kit-core, phantom-handset, oja-ghost, blackout-line, handset-polish, at-webhooks; 82 requirements), each with requirements, design and tasks reviewed by me before code. **Steering:** five files in `.kiro/steering/` (product, tech, structure, feature-phone UX, security) set the stack, the SMS and USSD limits, the emergency-copy rules and the privacy rules. **Hooks:** seven files in `.kiro/hooks/` (property tests on save for the format code, an import-boundary check for apps, a spec-change log line, a fixture-drift check). **Custom agents:** two read-only agents in `.kiro/agents/` (Spec Auditor, which found three safety behaviours with no tests that Kiro then wrote; USSD Menu Designer). **Property-based testing:** 32 fast-check test files; fast-check found a real counterexample (a negative zero inside an array broke the store contract), kept as a named regression test in `kit/test/store.pbt.test.ts`. Over 880 tests pass in CI. **Not used:** MCP, Kiro powers, Kiro CLI, Kiro web and Kiro Crew. **Who did what:** Kiro wrote all feature code and specs. Claude Code did repo setup, CI, AWS deployment scripts, verification of each Kiro batch and documentation, and typed my prompts into Kiro on my instruction; every action is logged in `docs/claude-code-log.md`. I made the product decisions and approved or rejected Kiro's proposals (`docs/kiro-log.md`).

- **Pre-existing code or work to disclose** (paste):

> No pre-existing code. The project started after Oct 30, 2026 (git history). Standard libraries only (React, Vite, Vitest, fast-check, zod, AWS SDK v3). The product plan and the five steering files were drafted before Kiro was used, in a planning session with Claude (claude.ai), and committed on 2026-11-12; they are not Kiro-generated. Blackout Line's ZIP table uses 33 coordinates from the US Census 2024 gazetteer. All other data is fictional demo data and is labelled as such.

- **Which bonus prizes:**
  - **Social Blitz:** NOT entering (owner chose not to do the social post, 2026-12-01).
  - **Blog Prize:** ENTER. Published 2026-12-01: https://dev.to/taiwo_ayomide/a-fast-check-counterexample-a-10-phone-and-a-spec-first-build-ghost-line-kit-154d (checked: public, about Kiro, says it was written for Kiroween 2026).
  - **Startup:** ENTER (owner chose yes, 2026-11-30). The founder confirmation means you are the founder and will keep building it. Founder: Ayomide. LinkedIn https://www.linkedin.com/in/taiwoayomide/ . Website https://devayomide.vercel.app/ . Text: `docs/submission/startup.md`.
  - **Best Student Project (Skeleton Crew):** ENTER (owner is a student). Needs: LinkedIn (above), student email, year, degree, school name. [YOU] send me school, degree, year and student email, or type them straight into Devpost.
  - **Best Kiro Crew App:** do not enter.
- **Registered for Kiroween 2025?** No (owner answered 2026-11-30). Do not enter Ghost of Kiroween Past.
- **Submitter type:** Individual (unless you had a teammate).
- **Employee of AWS?** No.
- **Skills and Kiro-again questions:** [YOU] answer honestly. These do not affect scoring.

## Before you press Submit
- Open the demo URL, repo, video, blog and social links in an incognito window.
- The video is on YouTube, Public or Unlisted, 3:00 or shorter.
- Submit by Thu Dec 3, 11:59 PM Lagos.
