#!/usr/bin/env python3
"""Builds the demo video from docs/submission/video/frames + scenes.json with ffmpeg.
Usage: python3 build.py [out_dir] [voiceover.wav|m4a]
Outputs (in out_dir, default ~/Movies/ghostline-clips):
  ghostline-demo-silent.mp4   captions only, no sound
  ghostline-demo-GUIDE.mp4    same, with the narration lines shown as subtitles (read along while recording)
  ghostline-demo-final.mp4    only if a voiceover file is given: captions + your voice
Written by Claude Code. No feature code."""
import json, math, os, subprocess, sys, textwrap, tempfile
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Movies/ghostline-clips')
voice = sys.argv[2] if len(sys.argv) > 2 else None
os.makedirs(out, exist_ok=True)
scenes = json.load(open(os.path.join(here, 'scenes.json')))
FONT = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
tmp = tempfile.mkdtemp()
from PIL import Image, ImageDraw, ImageFont

def compose(path, img, lines, size):
    W, H = 1920, 1080
    canvas = Image.new('RGB', (W, H), (13, 15, 22))
    im = Image.open(img).convert('RGB')
    r = min(1725 / im.width, 940 / im.height)
    im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
    canvas.paste(im, ((W - im.width) // 2, 0))
    d = ImageDraw.Draw(canvas)
    d.rectangle([0, 950, W, H], fill=(0, 0, 0))
    font = ImageFont.truetype(FONT, size)
    lh = size + 8
    y = 950 + (130 - lh * len(lines)) // 2
    for ln in lines:
        w = d.textlength(ln, font=font)
        d.text(((W - w) / 2, y), ln, font=font, fill=(255, 255, 255))
        y += lh
    canvas.save(path)

def seg(i, sc, guide):
    words = len(sc['vo'].split()); d = math.ceil(words / 2.3 + 1.0)
    img = os.path.join(here, 'frames', sc['img'] + '.jpg')
    png = os.path.join(tmp, f'f{i}{"g" if guide else ""}.png')
    if guide:
        lines = textwrap.wrap(f"[{i+1}/{len(scenes)}, {d}s]  " + sc['vo'], 100)
        compose(png, img, lines, 30 if len(lines) <= 3 else 24)
    else:
        compose(png, img, [sc['cap']], 46)
    vf = f"fade=t=in:st=0:d=0.4,fade=t=out:st={d-0.4}:d=0.4,format=yuv420p"
    f = os.path.join(tmp, f's{i}{"g" if guide else ""}.mp4')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-loop', '1', '-framerate', '30', '-t', str(d), '-i', png,
                    '-vf', vf, '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', f], check=True)
    return f, d

def build(guide, name):
    parts = [seg(i, s, guide) for i, s in enumerate(scenes)]
    lst = os.path.join(tmp, 'list.txt')
    open(lst, 'w').write(''.join(f"file '{p}'\n" for p, _ in parts))
    silent = os.path.join(out, name)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', silent], check=True)
    total = sum(d for _, d in parts)
    print(name, f'{total // 60}:{total % 60:02d}')
    return silent, total

silent, total = build(False, 'ghostline-demo-silent.mp4')
build(True, 'ghostline-demo-GUIDE.mp4')
if voice:
    final = os.path.join(out, 'ghostline-demo-final.mp4')
    vpath = os.path.expanduser(voice)
    adur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', vpath],
                                capture_output=True, text=True).stdout.strip())
    pad = max(0.0, adur - total) + 1.0  # hold the last frame so the last words are not cut
    gain = os.environ.get('VOICE_GAIN_DB', '0')  # raise a quiet recording, for example VOICE_GAIN_DB=30
    base = f"volume={gain}dB," if gain != '0' else ''
    if os.environ.get('VOICE_DENOISE') == '1':
        # steady fan or air-conditioner rumble: cut the low rumble and close a gentle gate in the pauses
        base += "highpass=f=130,agate=threshold=0.03:ratio=6:attack=10:release=400:range=0.06,"
    else:
        base += "highpass=f=110,"
    af = base + "alimiter=limit=0.95,loudnorm=I=-16:TP=-1.5:LRA=9"
    if os.environ.get('VOICE_OUT_NAME'):
        final = os.path.join(out, os.environ['VOICE_OUT_NAME'])
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', silent, '-i', vpath,
                    '-filter_complex', f"[0:v]tpad=stop_mode=clone:stop_duration={pad}[v];[1:a]{af}[a]",
                    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
                    '-c:a', 'aac', '-b:a', '192k', '-shortest', final], check=True)
    print('wrote', final, f'(voice {adur:.1f}s, picture {total}s + {pad:.1f}s hold)')
