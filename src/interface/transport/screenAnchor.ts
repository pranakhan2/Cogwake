// Places a floating element by a point on the map, in CSS pixels, keeping
// it inside the window and off the panels (goal card, top bar, drawing bar)
// where it would hide what the player reads. Used by the tag beside the
// finger and the labels beside snap rings, which follow the map every frame
// as it pans and turns.

/** The margin kept clear along the window's edges, in CSS pixels. */
const edgeMarginPixels = 8;

export interface ScreenOffset {
  /** Pixels right of the point to the element's centre. */
  readonly right: number;
  /** Pixels above the point to the element's bottom edge. */
  readonly above: number;
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export function placeBeside(target: HTMLElement, point: { readonly left: number; readonly top: number }, offset: ScreenOffset): void {
  const width = target.offsetWidth;
  const height = target.offsetHeight;
  const left = clamp(point.left + offset.right - width / 2, edgeMarginPixels, window.innerWidth - width - edgeMarginPixels);
  const highest = edgeMarginPixels;
  const lowest = window.innerHeight - height - edgeMarginPixels;
  // Above the finger is best; below it (still clear of the fingertip) is next.
  const above = clamp(point.top - offset.above - height, highest, lowest);
  const below = clamp(point.top + offset.above, highest, lowest);
  const panels = visiblePanels();
  const isClear = (top: number) => !panels.some((panel) => overlaps(panel, { left, top, right: left + width, bottom: top + height }));
  const top = isClear(above) || !isClear(below) ? above : below;
  const transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  if (target.style.transform !== transform) {
    target.style.transform = transform;
  }
}

/** Whether a panel covers the point, so a label pointing at it would point at the panel. */
export function isUnderPanel(point: { readonly left: number; readonly top: number }): boolean {
  return visiblePanels().some((panel) => point.left >= panel.left && point.left <= panel.right && point.top >= panel.top && point.top <= panel.bottom);
}

function visiblePanels(): Box[] {
  return [...document.querySelectorAll('.panel')].map((panel) => panel.getBoundingClientRect()).filter((box) => box.width > 0 && box.height > 0);
}

function overlaps(first: Box, second: Box): boolean {
  return first.left < second.right && second.left < first.right && first.top < second.bottom && second.top < first.bottom;
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(Math.max(value, lowest), Math.max(lowest, highest));
}
