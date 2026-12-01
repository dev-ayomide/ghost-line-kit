<!--
Replaces the earlier plan (2026-12-01). Claude Code built the picture for you; you only record your voice.
Screen recording was blocked on this Mac, so the video is made from full-quality screenshots of the live site and the public GitHub repo, with captions. It is a narrated walkthrough, not a live screen recording. Do not call it one.
-->

# Video: Claude Code made the picture, you add your voice

Files are in `~/Movies/ghostline-clips/` on your Mac:
- `ghostline-demo-GUIDE.mp4`: the same video with your lines shown as subtitles. Play this while you record your voice.
- `ghostline-demo-silent.mp4`: the clean video with captions, no sound. This is the one that gets your voice.

Length 2:50 (limit 3:00). 13 scenes; the lines are in `docs/submission/video/scenes.json` ("vo" field) and appear on screen in the GUIDE video.

## What you do (about 30 minutes)
1. Quiet room. Open QuickTime Player, File, **New Audio Recording**, microphone = MacBook Air Microphone.
2. Open `ghostline-demo-GUIDE.mp4` in another window and put it side by side (or on your phone/iPad).
3. Press record in QuickTime, then play the GUIDE video and **read each subtitle in your own words while its scene is on screen**. Keep the facts; change the wording to how you talk. Each scene shows its seconds at the start of the line, for example `[5/13, 19s]`. If a scene runs long, stop and tell me; I can lengthen it.
4. Stop and save as `voice.m4a` in `~/Movies/ghostline-clips/`. Do it twice, keep the better take.
5. Tell me "voice is ready". I run `python3 docs/submission/video/build.py ~/Movies/ghostline-clips ~/Movies/ghostline-clips/voice.m4a`, which writes `ghostline-demo-final.mp4` (video + your voice, loudness-levelled).
6. Upload `ghostline-demo-final.mp4` to YouTube (Public or Unlisted), title "Ghost Line Kit: AI agents for any phone (Kiroween 2026)", description: repo link, live link, "Built for Kiroween 2026 with Kiro".

## Facts you must keep in your narration
- Demo data is labelled as demo; no real phone was messaged; Blackout Line alerts are demo fixtures.
- Six specs, 82 requirements, 880+ tests.
- Fast-check found a negative zero inside an array that broke the store contract (not an amount being split).
- Who did what: you directed and decided; Claude Code did setup, deploy and checking and typed your prompts into Kiro; Kiro wrote the specs and code.

## Do not say or show
- That a real SMS or a real phone was used.
- That the alerts are live weather.
- Your `.env`, API keys, or the Africa's Talking page with the secret.
- Music you do not own (there is none in the video).

## Changing the picture
Scenes, images and captions are in `docs/submission/video/scenes.json` and `frames/`. To change anything, edit that file and run `python3 docs/submission/video/build.py` again.
