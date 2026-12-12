// Places a floating element by a point on the map, in CSS pixels, keeping
// it inside the window. Used by the tag beside the finger and the labels
// beside snap rings, which follow the map every frame as it pans and turns.

/** The margin kept clear along the window's edges, in CSS pixels. */
const edgeMarginPixels = 8;

export interface ScreenOffset {
  /** Pixels right of the point to the element's centre. */
  readonly right: number;
  /** Pixels above the point to the element's bottom edge. */
  readonly above: number;
}

export function placeBeside(target: HTMLElement, point: { readonly left: number; readonly top: number }, offset: ScreenOffset): void {
  const width = target.offsetWidth;
  const height = target.offsetHeight;
  const left = clamp(point.left + offset.right - width / 2, edgeMarginPixels, window.innerWidth - width - edgeMarginPixels);
  let top = point.top - offset.above - height;
  if (top < edgeMarginPixels) {
    // Too near the top: float below the point instead, still clear of the finger.
    top = point.top + offset.above;
  }
  const transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  if (target.style.transform !== transform) {
    target.style.transform = transform;
  }
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(Math.max(value, lowest), Math.max(lowest, highest));
}
