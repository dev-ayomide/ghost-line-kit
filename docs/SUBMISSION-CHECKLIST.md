# Submission checklist

Status as of 2026-11-30 (Claude Code). "Owner" means only you can do it; see `docs/OWNER-TODO.md`.

- [x] Public GitHub repo, MIT license visible in About (https://github.com/dev-ayomide/ghost-line-kit; description and topics set)
- [x] `/.kiro` at the root with specs (6), hooks (7 files), agents (2) and steering (5); NOT in .gitignore
- [x] Two apps in separate folders: `apps/oja-ghost`, `apps/blackout-line`
- [ ] ~~Night Shift Crew app~~ **Cut on purpose.** Do not enter the "Best Kiro Crew App" bonus. The write-up says Crew was not used.
- [x] Live URL works with no setup: https://d80movkh888as.cloudfront.net/ (checked on desktop and phone width; owner: open it in an incognito window before submitting)
- [x] Judge credentials: none needed
- [ ] Owner: demo video ≤ 3:00 on YouTube (public), no copyrighted music: ____________
- [x] Text description: `docs/submission/devpost-description.md` (owner: read it once, edit in your voice)
- [x] Kiro write-up covering every rules prompt: `docs/submission/kiro-writeup.md`
- [x] Category: Skeleton Crew
- [ ] Owner: `docs/kiro-log.md` entries in your own words (use `docs/submission/kiro-log-draft.md`)
- [ ] Owner: Lighthouse accessibility run (`docs/lighthouse-handset-polish.md`)
- [ ] Owner, bonus: Best Startup (founder confirmation, LinkedIn, website; `docs/submission/startup.md`)
- [ ] Owner, bonus: blog post URL (publish `docs/submission/blog-post.md` on DEV between Oct 30 and Dec 4, mentions Kiroween 2026)
- [ ] Owner, bonus: social post URL (starts with `#KiroweenHackathon26`, your own words)
- [ ] Owner: submit before Thu Dec 3, 11:59 PM Lagos (real deadline Fri Dec 4, 11:00 PM Lagos)

Verified by Claude Code today: 883 tests pass, typecheck clean, build OK, CI green, live routes answer (web, and sandbox-only SMS and USSD hooks), no secrets in the repo.
