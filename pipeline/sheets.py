"""Contact sheets of photographs, numbered, for somebody to look over."""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CELL, ACROSS = 500, 4


def sheet(shas, numbers, paths, to: Path, across: int = ACROSS, cell: int = CELL) -> None:
    down = -(-len(shas) // across)
    page = Image.new("RGB", (across * cell, down * (cell + 22)), "#111")
    draw, font = ImageDraw.Draw(page), ImageFont.load_default(18)
    for i, (n, path) in enumerate(zip(numbers, paths)):
        im = Image.open(path).convert("RGB")
        im.thumbnail((cell - 6, cell - 6))
        x, y = i % across * cell, i // across * (cell + 22)
        page.paste(im, (x + (cell - im.width) // 2, y + 22 + (cell - im.height) // 2))
        draw.text((x + 6, y), f"#{n}", fill="#fff", font=font)
    page.save(to, quality=88)
