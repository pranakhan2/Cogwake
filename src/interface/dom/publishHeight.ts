// Lets the stylesheet make room for a part whose size depends on its words
// (the goal card, the drawing bar): the part's current height or width is
// kept in a CSS variable on the interface, so other parts can sit clear of it.

export function publishHeight(part: HTMLElement, target: HTMLElement, variableName: `--${string}`): void {
  publishSize(part, target, variableName, (box) => box.height);
}

export function publishWidth(part: HTMLElement, target: HTMLElement, variableName: `--${string}`): void {
  publishSize(part, target, variableName, (box) => box.width);
}

function publishSize(part: HTMLElement, target: HTMLElement, variableName: `--${string}`, measure: (box: DOMRect) => number): void {
  if (typeof ResizeObserver === 'undefined') {
    return;
  }
  const observer = new ResizeObserver(() => {
    // A hidden part takes no room.
    const size = part.hidden ? 0 : measure(part.getBoundingClientRect());
    target.style.setProperty(variableName, `${Math.ceil(size)}px`);
  });
  observer.observe(part);
}
