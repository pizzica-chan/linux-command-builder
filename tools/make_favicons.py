"""favicon.svg と同じ図形から、favicon.ico と apple-touch-icon.png を作る。

使い方（リポジトリの直下で）: python tools/make_favicons.py
Pillow が要る。図形を変えたときは、favicon.svg とこのファイルの LINES の両方を直す。
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SCALE = 16  # 拡大して描いてから縮め、輪郭をなめらかにする

BG = '#1a1f2b'
WIDTH = 3
# favicon.svg と同じ、32×32 の座標
LINES = [('#7ee2a0', [(8, 9.5), (15, 16), (8, 22.5)]), ('#ffd166', [(17.5, 22.5), (24.5, 22.5)])]


def draw(size, rounded=True, padding=0.0):
    """size ピクセルの画像を描く。padding は図柄を縮める割合（apple-touch-icon で余白を取るため）。"""
    big = size * SCALE
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    unit = big / 32
    d.rounded_rectangle([0, 0, big - 1, big - 1], radius=7 * unit if rounded else 0, fill=BG)
    k = 1 - padding
    w = WIDTH * k * unit
    for color, points in LINES:
        ps = [((16 + (x - 16) * k) * unit, (16 + (y - 16) * k) * unit) for x, y in points]
        d.line(ps, fill=color, width=round(w))
        for x, y in ps:  # 線の端と角を丸くする
            d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=color)
    return img.resize((size, size), Image.LANCZOS)


def main():
    icons = [draw(s) for s in (16, 32, 48)]
    icons[2].save(ROOT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)], append_images=icons[:2])
    # iOS は角を自分で丸めるので、角は丸めずに地を全体に塗る
    draw(180, rounded=False, padding=0.12).convert('RGB').save(ROOT / 'apple-touch-icon.png')
    print('wrote favicon.ico, apple-touch-icon.png')


if __name__ == '__main__':
    main()
