"""Makes the README's pictures in docs/media from what panels.mjs and motion.mjs left in tools/readme/raw.

python tools/readme/frames.py          every picture, three at a time
python tools/readme/frames.py hero     only this one
"""
import bisect, glob, json, os, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw

RAW = os.environ.get('RAW', 'tools/readme/raw')
OUT = 'docs/media'
FPS = 11
RECTS = json.load(open(f'{RAW}/panels/rects.json'))  # where the empty phone of a panel is, and its film


def rounded(w, h, r):
    big = Image.new('L', (w * 4, h * 4), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, w * 4 - 1, h * 4 - 1), r * 4, fill=255)
    return big.resize((w, h), Image.LANCZOS)


def make(name):
    base = Image.open(f'{RAW}/panels/{name}.png').convert('RGBA')
    out = f'{OUT}/{name}.webp'
    spot = RECTS[name]
    if not spot:
        base.save(out, quality=86, method=4)
        return f'{name} {os.path.getsize(out) // 1000} kB'
    folder = f"{RAW}/clips/{spot['clip']}"
    files = sorted(glob.glob(folder + '/*.jpg'))
    times = json.load(open(folder + '/times.json'))
    times, end = times[:len(files)], times[-1]
    base = base.resize((1280, round(base.height * 1280 / base.width)), Image.LANCZOS)
    x, y, w, h = (round(spot[k]) for k in 'xywh')
    mask = rounded(w, h, round(w * .125))

    def frame(t):
        im = base.copy()
        file = files[max(0, bisect.bisect_right(times, t) - 1)]
        im.paste(Image.open(file).convert('RGB').resize((w, h), Image.LANCZOS), (x, y), mask)
        return im

    n = int((end - times[0]) * FPS)
    first = frame(times[0])
    first.save(f'{OUT}/{name}-still.webp', quality=84, method=4)  # for whoever asked for less motion
    rest = (frame(times[0] + i / FPS) for i in range(1, n))
    first.save(out, save_all=True, append_images=rest, duration=[round(1000 / FPS)] * (n - 1) + [1500], loop=0, quality=72, method=2)
    return f'{name} {n} frames {os.path.getsize(out) // 1000} kB'


if __name__ == '__main__':
    with ProcessPoolExecutor(3) as pool:
        for line in pool.map(make, sys.argv[1:] or RECTS):
            print(line, flush=True)
