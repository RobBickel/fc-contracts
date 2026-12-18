#!/usr/bin/env python3
"""Generates catalog artwork (catalog.yaml Title.artwork) and writes the paths and credits into fixtures/home.json.

- Blender Foundation open movies (CC BY 3.0): a frame grabbed from the film itself, centre-cropped to 16:9, credited.
- Everything else (third-party test clips, our own fixtures): a designed title card in the title's accent colour. We
  don't publish frames of test content we don't hold rights to.

Outputs per title: artwork/<id>/backdrop.jpg (1280x720) and artwork/<id>/thumb.jpg (512x288).
Needs ffmpeg (frame grabs read the films over HTTPS) and Pillow. Fonts: macOS Helvetica Neue.
"""
import json, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.join(HERE, "..", "home.json")
FONT = "/System/Library/Fonts/HelveticaNeue.ttc"

FILMS = {
    "big-buck-bunny": ("https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", 160,
                       "Frame from Big Buck Bunny © Blender Foundation | peach.blender.org, CC BY 3.0"),
    "sintel": ("https://storage.googleapis.com/shaka-demo-assets/sintel/v-1440p-9000k-libx264.mp4", 700,
               "Frame from Sintel © Blender Foundation | durian.blender.org, CC BY 3.0"),
    "tears-of-steel": ("https://storage.googleapis.com/shaka-demo-assets/tos-ttml/v-1080p-4500k-libx264.mp4", 140,
                       "Frame from Tears of Steel © Blender Foundation | mango.blender.org, CC BY 3.0"),
}


def crop_16x9(im):
    w, h = im.size
    if w * 9 > h * 16:
        nw = h * 16 // 9
        return im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    nh = w * 9 // 16
    return im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))


def frame(url, t):
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, "f.png")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", str(t), "-i", url, "-frames:v", "1", out], check=True)
        return crop_16x9(Image.open(out).convert("RGB"))


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def card(title, w=1920, h=1080, text=True):
    """Title card: accent gradient, soft glow, a faint test-signal grid; the title and a small label when text=True
    (thumbnails). Backdrops carry no text: clients draw the title over them."""
    accent = hex_rgb(title["accent"])
    base = Image.new("RGB", (w, h), (11, 11, 15))
    # Diagonal: dark bottom-left to accent top-right (average of a horizontal and an inverted vertical ramp).
    horiz = Image.linear_gradient("L").rotate(90).resize((w, h)).transpose(Image.FLIP_LEFT_RIGHT)
    vert = Image.linear_gradient("L").resize((w, h)).transpose(Image.FLIP_TOP_BOTTOM)
    grad = Image.blend(horiz, vert, 0.5)
    base = Image.composite(Image.new("RGB", (w, h), tuple(int(c * 0.9) for c in accent)), base, grad.point(lambda v: int(v * 0.85)))
    glow = Image.new("L", (w, h), 0)
    ImageDraw.Draw(glow).ellipse((w * 0.45, -h * 0.4, w * 1.3, h * 0.9), fill=110)
    base = Image.composite(Image.new("RGB", (w, h), tuple(min(255, c + 70) for c in accent)), base, glow.filter(ImageFilter.GaussianBlur(160)))
    d = ImageDraw.Draw(base, "RGBA")
    for x in range(0, w, 96):
        d.line((x, 0, x, h), fill=(255, 255, 255, 14), width=2)
    for y in range(0, h, 96):
        d.line((0, y, w, y), fill=(255, 255, 255, 14), width=2)
    if not text:
        return base
    label = f"TEST STREAM · {title['stream']['format'].upper()}"
    d.text((120, h - 330), label, font=ImageFont.truetype(FONT, 40, index=1), fill=(255, 255, 255, 190))
    name = title["name"].split(" (")[0]
    size = 150
    f = ImageFont.truetype(FONT, size, index=1)
    while d.textlength(name, font=f) > w - 240 and size > 70:
        size -= 6; f = ImageFont.truetype(FONT, size, index=1)
    d.text((114, h - 290), name, font=f, fill=(255, 255, 255, 245))
    return base


def save(im, path, size, quality):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.resize(size, Image.LANCZOS).save(path, "JPEG", quality=quality, optimize=True, progressive=True)


def main():
    home = json.load(open(HOME))
    for rail in home["rails"]:
        for t in rail["titles"]:
            if t["id"] in FILMS:
                url, sec, credit = FILMS[t["id"]]
                im = frame(url, sec)
                back = thumb = im
            else:
                back, thumb, credit = card(t, text=False), card(t), None
            rel = f"artwork/{t['id']}"
            save(back, os.path.join(HERE, "..", rel, "backdrop.jpg"), (1280, 720), 82)
            save(thumb, os.path.join(HERE, "..", rel, "thumb.jpg"), (512, 288), 80)
            t["artwork"] = {"thumbnail": f"{rel}/thumb.jpg", "backdrop": f"{rel}/backdrop.jpg", **({"credit": credit} if credit else {})}
            print("artwork:", t["id"], "frame" if credit else "card")
    with open(HOME, "w") as f:
        json.dump(home, f, indent=2, ensure_ascii=False); f.write("\n")


if __name__ == "__main__":
    main()
