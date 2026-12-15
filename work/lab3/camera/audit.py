"""Read only. Python 3.9+ and ffmpeg on PATH. No image files are created.

From repository root, run python3 -B work/lab3/camera/audit.py
Use --frames work/v10/review to inspect the original PNG captures and stats.
"""
from pathlib import Path
from argparse import ArgumentParser
import base64
import json
import subprocess

WIDTH, HEIGHT = 1280, 720
SIZE = WIDTH * HEIGHT
# Manually traced axis-aligned envelopes; right and lower edges excluded.
# Rectangles include negative space and are not segmentation masks.
REGIONS = {
    'lock': {
        'hunter': (464, 306, 551, 567),
        'shirt': (489, 367, 510, 416),
        'zheng-near-arm': (749, 243, 906, 322),
        'far-bank-control': (40, 72, 390, 214),
    },
    'back': {
        'hunter': (532, 128, 743, 624),
        'shirt': (596, 239, 669, 341),
        'far-bank-control': (40, 72, 390, 214),
    }
}
# Transcribed from the original captures for a checkout without raw/QA caches.
BASE = {
    'lock': [(217, 1381329), (214, 1381323)],
    'back': [(70, 829049), (68, 829029)],
}

def decode(data):
    pix = subprocess.check_output(['ffmpeg', '-v', 'error', '-nostdin', '-i', 'pipe:0',
                                   '-frames:v', '1', '-pix_fmt', 'rgb24',
                                   '-f', 'rawvideo', 'pipe:1'], input=data)
    if len(pix) != SIZE * 3:
        raise ValueError('Unexpected frame size')
    return pix

def compare(images, panels):
    # Largest absolute 8-bit RGB channel change, not a perceptual distance.
    old, new = images
    delta = bytearray(map(lambda p, q: abs(p - q), old, new))
    for i in range(SIZE):
        j = i * 3
        delta[i] = max(delta[j], delta[j+1], delta[j+2])
    diff = delta[:SIZE]
    whole = sum(d >= 16 for d in diff)
    for label, (l, t, r, b) in dict(full=(0, 0, WIDTH, HEIGHT), **panels).items():
        roi = b''.join(diff[y*WIDTH+l:y*WIDTH+r] for y in range(t, b))
        count = sum(d >= 16 for d in roi)
        print(f'  {label:18s} {r-l}x{b-t}, box={100*len(roi)/SIZE:.2f}% screen, '
              f'D>=16: {count} pixels, {100*count/len(roi):.2f}% box, '
              f'{100*count/SIZE:.3f}% screen, {100*count/max(1,whole):.2f}% of total changes')

def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument('--frames', type=Path, help='directory with prior/ and tested/')
    p.add_argument('--study', type=Path,
                   default=Path(__file__).resolve().parents[3] / 'outputs/Shanhai-X-study.html')
    opts = p.parse_args()
    if opts.frames:
        print('Captures from PNG frames, counters from stats.json')
        dirs = [opts.frames / k for k in ('prior', 'tested')]
        records = [{x['name']: (x['calls'], x['triangles'])
                    for x in json.loads((d / 'stats.json').read_text())} for d in dirs]
    else:
        print('Released JPEG comparison frames, counters from recorded notes')
        src = opts.study.read_text(encoding='utf8').split('const shots=', 1)[1]
        shots = {s[-1]: s for s in json.JSONDecoder().raw_decode(src)[0]}
    for name, panels in REGIONS.items():
        if opts.frames:
            images = [decode((d / (name + '.png')).read_bytes()) for d in dirs]
            counters = [r[name] for r in records]
            if counters != BASE[name]:
                raise ValueError('Captured counters changed, check sample version')
        else:
            images = [decode(base64.b64decode(s.split(',', 1)[1], validate=True))
                      for s in shots[name][2:4]]
            counters = BASE[name]
        print(name, 'V9 -> V10 calls and triangles', counters)
        compare(images, panels)

if __name__ == '__main__':
    main()
