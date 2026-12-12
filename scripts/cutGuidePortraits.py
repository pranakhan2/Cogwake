"""Cuts the guide's portraits out of her character sheet.

The sheet (docs/art-reference/guide-character-sheet.png, 1448 x 1086) has
her full-length pose on the left and three expression busts along the
bottom. Each portrait is cropped by a box below, its cream paper background
is removed by a flood fill that starts at the edge of the box (so the cream
blouse, ringed by the drawing's outlines, is kept), and the result is
trimmed and saved as WebP into public/art/guide/.

Re-run it when better art arrives, adjusting the boxes if the layout moved:

    python3 scripts/cutGuidePortraits.py [--preview FOLDER]

With --preview, each portrait is also saved on a light and a dark backdrop,
to check the cut for halos and holes by eye.
"""

import argparse
from collections import deque
from dataclasses import dataclass
from pathlib import Path

import numpy
from PIL import Image

REPOSITORY = Path(__file__).resolve().parent.parent
SHEET_PATH = REPOSITORY / "docs/art-reference/guide-character-sheet.png"
OUTPUT_FOLDER = REPOSITORY / "public/art/guide"

# How far, in RGB distance, a pixel may be from the paper colour and still be
# paper. Low enough that the flood fill stops at the pale blouse where the
# busts' cut edge runs through it without an outline.
PAPER_TOLERANCE = 20
# An enclosed patch (a gap under the briefcase handle) counts as paper only
# when it is this close to the paper colour and at least this big.
ENCLOSED_PAPER_TOLERANCE = 12
SMALLEST_ENCLOSED_PATCH = 40
# Edge pixels fade from fully clear to fully solid across this distance
# range, which keeps the drawing's anti-aliasing as a soft edge.
EDGE_CLEAR_DISTANCE = 6
EDGE_SOLID_DISTANCE = 60
# The floor shadow painted under her boots: below its top row, anything paler
# than the boots (mean channel value) is shadow, not figure. It is kept as a
# see-through shadow of this colour, as dark as it looks on the paper.
PALEST_BOOT_BRIGHTNESS = 140
SHADOW_COLOUR = numpy.array([52.0, 34.0, 30.0])


@dataclass(frozen=True)
class Portrait:
    file_name: str
    # Crop box on the sheet: (left, top, right, bottom) in sheet pixels.
    box: tuple[int, int, int, int]
    # The tallest the saved picture may be; busts keep the sheet's own size.
    maximum_height: int
    webp_quality: int
    # Sheet row where the painted floor shadow starts; None where there is none.
    shadow_from_row: int | None = None


PORTRAITS = [
    # The knowing smirk: the bottom-left bust. Her default face.
    Portrait("smirk", box=(455, 742, 702, 1062), maximum_height=320, webp_quality=86),
    # The delighted laugh, eyes closed: the bottom-middle bust.
    Portrait("laugh", box=(700, 742, 934, 1062), maximum_height=320, webp_quality=86),
    # Thinking, finger to her chin: the bottom-right bust. Stops short of the detail panels.
    Portrait("thinking", box=(926, 742, 1166, 1062), maximum_height=320, webp_quality=86),
    # The full-length pose with her briefcase. The box clips the edge of the
    # front-view turnaround's sleeve; only the largest shape is kept, so it drops out.
    Portrait("full-figure", box=(80, 0, 526, 1080), maximum_height=900, webp_quality=82, shadow_from_row=1028),
]


def cut(sheet: numpy.ndarray, portrait: Portrait) -> Image.Image:
    left, top, right, bottom = portrait.box
    pixels = sheet[top:bottom, left:right].astype(numpy.float64)
    paper = paper_colour(pixels)
    distance = numpy.sqrt(((pixels - paper) ** 2).sum(axis=2))
    # The sheet was sharpened, leaving a ring of pixels brighter than the
    # paper just outside every outline. They are paper too, or they would
    # show as a white halo against the sea.
    distance_outside = numpy.where(brighter_than(pixels, paper), 0, distance)

    floor_shadow = numpy.zeros(distance.shape, dtype=bool)
    if portrait.shadow_from_row is not None:
        shadow_rows = slice(max(0, portrait.shadow_from_row - top), None)
        floor_shadow[shadow_rows] = pixels[shadow_rows].mean(axis=2) > PALEST_BOOT_BRIGHTNESS
    background = flood_from_border((distance_outside < PAPER_TOLERANCE) | floor_shadow)
    background |= enclosed_paper(distance < ENCLOSED_PAPER_TOLERANCE, background)
    figure = largest_shape(~background)

    alpha = soft_alpha(figure, distance_outside)
    colour = without_paper_fringe(pixels, alpha, paper)
    add_see_through_shadow(colour, alpha, pixels, paper, floor_shadow & background)
    rgba = numpy.dstack([colour, alpha * 255]).round().clip(0, 255).astype(numpy.uint8)
    image = Image.fromarray(rgba, "RGBA")
    image = image.crop(padded(image.getchannel("A").point(lambda value: 255 if value > 4 else 0).getbbox(), image.size))
    if image.height > portrait.maximum_height:
        width = round(image.width * portrait.maximum_height / image.height)
        image = image.resize((width, portrait.maximum_height), Image.LANCZOS)
    return image


def add_see_through_shadow(colour, alpha, pixels, paper, shadow) -> None:
    """Repaints the floor shadow in one dark colour, only as opaque as it needs to be to look the same on the paper."""
    paper_brightness = paper.mean()
    darkening = (paper_brightness - pixels.mean(axis=2)) / (paper_brightness - SHADOW_COLOUR.mean())
    shadow_alpha = numpy.where(shadow, darkening.clip(0, 1), 0)
    deeper = shadow_alpha > alpha
    alpha[deeper] = shadow_alpha[deeper]
    colour[deeper] = SHADOW_COLOUR


def paper_colour(pixels: numpy.ndarray) -> numpy.ndarray:
    """The median of the crop's border, which is all paper apart from a few strokes."""
    border = numpy.concatenate([pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]])
    return numpy.median(border, axis=0)


def brighter_than(pixels: numpy.ndarray, paper: numpy.ndarray) -> numpy.ndarray:
    """Pixels at least as bright as the paper in every channel, give or take a little noise."""
    return (pixels >= paper - 3).all(axis=2)


def flood_from_border(passable: numpy.ndarray) -> numpy.ndarray:
    """Every passable pixel reachable from the edge of the crop without crossing a stroke."""
    height, width = passable.shape
    reached = numpy.zeros_like(passable)
    queue = deque()
    for row, column in border_pixels(height, width):
        if passable[row, column] and not reached[row, column]:
            reached[row, column] = True
            queue.append((row, column))
    spread(queue, passable, reached)
    return reached


def border_pixels(height: int, width: int):
    for column in range(width):
        yield 0, column
        yield height - 1, column
    for row in range(height):
        yield row, 0
        yield row, width - 1


def spread(queue: deque, passable: numpy.ndarray, reached: numpy.ndarray) -> None:
    """Grows `reached` through passable neighbours (four-way) of everything queued."""
    height, width = passable.shape
    while queue:
        row, column = queue.popleft()
        for next_row, next_column in ((row - 1, column), (row + 1, column), (row, column - 1), (row, column + 1)):
            if 0 <= next_row < height and 0 <= next_column < width and passable[next_row, next_column] and not reached[next_row, next_column]:
                reached[next_row, next_column] = True
                queue.append((next_row, next_column))


def shapes(mask: numpy.ndarray) -> list[numpy.ndarray]:
    """The connected patches of the mask, each as a mask of its own."""
    labelled = numpy.zeros_like(mask)
    found = []
    for row, column in zip(*numpy.nonzero(mask)):
        if labelled[row, column]:
            continue
        patch = numpy.zeros_like(mask)
        patch[row, column] = True
        spread(deque([(row, column)]), mask, patch)
        labelled |= patch
        found.append(patch)
    return found


def enclosed_paper(paper_like: numpy.ndarray, background: numpy.ndarray) -> numpy.ndarray:
    """Patches of clean paper the flood could not reach, such as the gap inside the briefcase handle."""
    enclosed = numpy.zeros_like(paper_like)
    for patch in shapes(paper_like & ~background):
        if patch.sum() >= SMALLEST_ENCLOSED_PATCH:
            enclosed |= patch
    return enclosed


def largest_shape(mask: numpy.ndarray) -> numpy.ndarray:
    """Only the figure: drops stray bits of neighbouring drawings caught by the box."""
    return max(shapes(mask), key=lambda patch: patch.sum())


def grown(mask: numpy.ndarray) -> numpy.ndarray:
    """The mask grown by one pixel in every direction."""
    padded_mask = numpy.pad(mask, 1)
    result = numpy.zeros_like(mask)
    for row_shift in (0, 1, 2):
        for column_shift in (0, 1, 2):
            result |= padded_mask[row_shift : row_shift + mask.shape[0], column_shift : column_shift + mask.shape[1]]
    return result


def box_blurred(values: numpy.ndarray) -> numpy.ndarray:
    padded_values = numpy.pad(values, 1, mode="edge")
    total = sum(
        padded_values[row_shift : row_shift + values.shape[0], column_shift : column_shift + values.shape[1]]
        for row_shift in (0, 1, 2)
        for column_shift in (0, 1, 2)
    )
    return total / 9


def soft_alpha(figure: numpy.ndarray, distance: numpy.ndarray) -> numpy.ndarray:
    """Solid inside the figure, clear outside, and a soft one-pixel edge between that follows the strokes' own anti-aliasing."""
    alpha = figure.astype(numpy.float64)
    from_paper = ((distance - EDGE_CLEAR_DISTANCE) / (EDGE_SOLID_DISTANCE - EDGE_CLEAR_DISTANCE)).clip(0, 1)
    outer_edge = grown(figure) & ~figure
    inner_edge = figure & grown(~figure)
    alpha[outer_edge] = from_paper[outer_edge] * 0.8
    alpha[inner_edge] = numpy.maximum(from_paper[inner_edge], box_blurred(figure.astype(numpy.float64))[inner_edge])
    return alpha


def without_paper_fringe(pixels: numpy.ndarray, alpha: numpy.ndarray, paper: numpy.ndarray) -> numpy.ndarray:
    """Takes the paper's colour back out of half-clear edge pixels, so no cream halo shows on a dark backdrop."""
    colour = pixels.copy()
    partial = (alpha > 0.02) & (alpha < 1)
    weight = alpha[partial][:, None]
    colour[partial] = (pixels[partial] - (1 - weight) * paper) / weight
    return colour.clip(0, 255)


def padded(bounds: tuple[int, int, int, int], size: tuple[int, int], margin: int = 2) -> tuple[int, int, int, int]:
    left, top, right, bottom = bounds
    return max(0, left - margin), max(0, top - margin), min(size[0], right + margin), min(size[1], bottom + margin)


def save_previews(image: Image.Image, name: str, folder: Path) -> None:
    """The portrait on the game's cream panel colour and on a dark backdrop, side by side."""
    preview = Image.new("RGB", (image.width * 2 + 30, image.height + 20), (241, 228, 198))
    preview.paste(Image.new("RGB", (image.width + 15, image.height + 20), (34, 30, 36)), (image.width + 15, 0))
    preview.paste(image, (10, 10), image)
    preview.paste(image, (image.width + 20, 10), image)
    preview.save(folder / f"{name}-preview.png")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--preview", type=Path, help="also save each portrait on light and dark backdrops into this folder")
    arguments = parser.parse_args()

    sheet = numpy.asarray(Image.open(SHEET_PATH).convert("RGB"))
    OUTPUT_FOLDER.mkdir(parents=True, exist_ok=True)
    for portrait in PORTRAITS:
        image = cut(sheet, portrait)
        path = OUTPUT_FOLDER / f"{portrait.file_name}.webp"
        image.save(path, "WEBP", quality=portrait.webp_quality, method=6, alpha_quality=90)
        print(f"{path.relative_to(REPOSITORY)}: {image.width} x {image.height}, {path.stat().st_size // 1024} kB")
        if arguments.preview is not None:
            arguments.preview.mkdir(parents=True, exist_ok=True)
            save_previews(image, portrait.file_name, arguments.preview)


if __name__ == "__main__":
    main()
