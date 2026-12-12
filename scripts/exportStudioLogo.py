"""Exports the studio logo for the splash screen.

The logo (docs/art-reference/desert-stardust-studios-logo.png, 1536 x 1024,
neon on black) is saved as WebP at a few widths into public/art/studio/, so
a phone downloads a small file and a high-density iPad a sharp one. The
picture is never cropped: its black surround is part of the glow, and the
splash page is the same black.

Re-run it when the logo changes:

    python3 scripts/exportStudioLogo.py
"""

from pathlib import Path

from PIL import Image

REPOSITORY = Path(__file__).resolve().parent.parent
LOGO_PATH = REPOSITORY / "docs/art-reference/desert-stardust-studios-logo.png"
OUTPUT_FOLDER = REPOSITORY / "public/art/studio"

# Widths in pixels. 768 suits a phone, 1152 a tablet at 1x, 1536 (the
# original) a high-density tablet or desktop. index.html lists the same
# widths in the logo's srcset; keep the two in step.
EXPORT_WIDTHS = (768, 1152, 1536)
# High enough that the neon edges stay crisp; the black compresses to nothing.
WEBP_QUALITY = 86


def export_logo() -> None:
    OUTPUT_FOLDER.mkdir(parents=True, exist_ok=True)
    with Image.open(LOGO_PATH) as original:
        logo = original.convert("RGB")
    for width in EXPORT_WIDTHS:
        height = round(logo.height * width / logo.width)
        resized = logo if width == logo.width else logo.resize((width, height), Image.Resampling.LANCZOS)
        output_path = OUTPUT_FOLDER / f"desert-stardust-studios-{width}.webp"
        resized.save(output_path, "WEBP", quality=WEBP_QUALITY, method=6)
        print(f"saved {output_path.relative_to(REPOSITORY)} ({output_path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    export_logo()
