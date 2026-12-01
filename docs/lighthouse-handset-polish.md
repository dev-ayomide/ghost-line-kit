# Lighthouse accessibility check: handset-polish (task 8.2)

Status: **not run yet.** The owner runs it by hand and fills in the table below. Target: accessibility score 95 or higher, on mobile and on desktop (requirement 7.5).

## Steps

1. Start from a clean build of the commit you want to record.
   ```sh
   cd ghost-line-kit
   pnpm install
   pnpm --filter phantom-handset build
   ```
2. Serve the built page. It needs no API for the accessibility audit.
   ```sh
   cd phantom-handset
   npx vite preview --port 4173
   ```
   Leave it running. Note the commit: `git rev-parse --short HEAD`.
3. Open `http://localhost:4173/` in Chrome in a **new Incognito window** (extensions off, so they cannot change the score).
4. Open DevTools (Cmd+Option+I), then the **Lighthouse** panel.
5. Run 1, mobile:
   - Mode: **Navigation**. Device: **Mobile**. Categories: tick **Accessibility** and **Performance** (the Performance score also shows layout shift and font loading for requirement 7). Untick the others.
   - Press **Analyze page load**. Write down the Accessibility score, plus Performance, Cumulative Layout Shift (CLS) and Total Blocking Time.
6. Run 2, desktop: same settings with Device: **Desktop**.
7. Run 3, reduced motion (optional but useful): in DevTools, Cmd+Shift+P, type "Emulate CSS prefers-reduced-motion", choose **reduce**, reload, then repeat the mobile run. Check that the hero shows the text frame and a "Play demo" button.
8. For any item under **Accessibility > Failed audits**, open it, note the element, and tell Kiro. Each failure on a new control (chips, tabs, hero demo, strip) should be fixed under task 8.2.
9. Fill in the table, then commit this file. Do not edit `docs/kiro-log.md` for this.

## Quick manual checks to do in the same session

- Press Tab from the top: the order is skip link, hero button, hero demo Pause/Play, then the app tabs, the phone, the chips. Every stop shows a yellow focus ring.
- On the tabs, Left/Right/Home/End move and select. Only the selected tab is a Tab stop.
- Click a chip twice quickly: one message is sent.
- Page does not jump while the fonts load (reload with Network throttled to "Slow 4G").

## Results (fill in)

| Date | Commit | Device | Accessibility | Performance | CLS | Notes |
|---|---|---|---|---|---|---|
| 2026-12-01 | live site (deployed build) | Mobile | 100 | 88 | not recorded | Run by the owner in Chrome Incognito. Reported as the second of two runs; owner to confirm it was the mobile run. |
| 2026-12-01 | live site (deployed build) | Desktop | 100 | 89 | not recorded | Run by the owner in Chrome Incognito. |
| | | Mobile, reduced motion | | | | |

Bundle budget (task 8.1) is checked separately with `pnpm --filter phantom-handset build && pnpm --filter phantom-handset budget`.
