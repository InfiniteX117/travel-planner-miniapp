"""Generate the small tab-bar PNG icons used by the native WeChat mini program.

Requires Pillow. Run from the project root:
    python scripts/generate-icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw


SCALE = 4
SIZE = 81
CANVAS = SIZE * SCALE
OUT = Path(__file__).resolve().parent.parent / "miniprogram" / "assets" / "tabbar"

COLORS = {
    "": "#8A918C",
    "-active": "#1E5B4F",
}
ACCENT = "#D29A5C"


def s(value):
    return round(value * CANVAS / 81)


def line(draw, points, color, width=4.5):
    draw.line([(s(x), s(y)) for x, y in points], fill=color, width=s(width), joint="curve")
    radius = s(width) / 2
    for x, y in (points[0], points[-1]):
        draw.ellipse((s(x) - radius, s(y) - radius, s(x) + radius, s(y) + radius), fill=color)


def circle(draw, cx, cy, radius, outline, width=4.5, fill=None):
    box = (s(cx - radius), s(cy - radius), s(cx + radius), s(cy + radius))
    draw.ellipse(box, outline=outline, width=s(width), fill=fill)


def draw_book(draw, color, active):
    # Open travel journal: two curved pages and a centre fold.
    if active:
        left_page = [(s(x), s(y)) for x, y in [(40, 24), (29, 20), (14, 21), (14, 58), (29, 57), (40, 63)]]
        right_page = [(s(x), s(y)) for x, y in [(41, 24), (52, 20), (67, 21), (67, 58), (52, 57), (41, 63)]]
        draw.polygon(left_page, fill="#EAF1ED")
        draw.polygon(right_page, fill="#F3EFE4")
    line(draw, [(40.5, 24), (29, 20), (14, 21), (14, 58), (29, 57), (40.5, 64), (52, 57), (67, 58), (67, 21), (52, 20), (40.5, 24)], color)
    line(draw, [(40.5, 25), (40.5, 63)], color, width=4)
    # Short text lines on the pages.
    line(draw, [(23, 31), (32, 32)], color, width=3)
    line(draw, [(23, 39), (32, 40)], color, width=3)
    line(draw, [(23, 47), (29, 48)], color, width=3)
    line(draw, [(49, 32), (58, 31)], color, width=3)
    line(draw, [(49, 40), (58, 39)], color, width=3)
    if active:
        circle(draw, 60, 15, 4.2, ACCENT, width=0, fill=ACCENT)


def draw_itinerary(draw, color, active):
    # A three-stop route: stop markers connected to destination lines.
    for index, y in enumerate([21, 40.5, 60]):
        if active and index == 0:
            circle(draw, 18, y, 6.2, ACCENT, width=0, fill=ACCENT)
            line(draw, [(15, y), (17.5, y + 2.6), (22, y - 2.6)], "#FFFEFB", width=2.5)
        else:
            circle(draw, 18, y, 5.5, color, width=4, fill="#FFFEFB" if active else None)
            if active and index == 2:
                circle(draw, 18, y, 6.2, color, width=0, fill=color)
        line(draw, [(32, y), (68, y)], color, width=4.5 if index != 2 else 3.5)
        if index < 2:
            # short connector ticks between stops
            line(draw, [(18, y + 10), (18, y + 9)], color, width=2)


def draw_settings(draw, color, active):
    # Three sliders, each with a knob in a different position.
    rows = [(22, 31), (40.5, 52), (59, 24)]
    for index, (y, knob_x) in enumerate(rows):
        line(draw, [(14, y), (67, y)], color, width=4)
        circle(draw, knob_x, y, 8.2, "#FFFEFB", width=0, fill="#FFFEFB")
        if active and index == 1:
            circle(draw, knob_x, y, 7.5, ACCENT, width=5.2, fill="#FFFEFB")
        else:
            circle(draw, knob_x, y, 7.5, color, width=4.5, fill="#FFFEFB")


def render(name, painter, color, active):
    image = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    painter(draw, color, active)
    image = image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    image.save(OUT / f"{name}{'-active' if active else ''}.png", optimize=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    painters = {"home": draw_book, "trip": draw_itinerary, "settings": draw_settings}
    for name, painter in painters.items():
        for suffix, color in COLORS.items():
            render(name, painter, color, suffix == "-active")
    print(f"Generated {len(painters) * len(COLORS)} icons in {OUT}")


if __name__ == "__main__":
    main()
