// Lets the stylesheet make room for a part whose height depends on its
// words (the goal card, the build tray): the part's current height is kept in
// a CSS variable on the interface, so other parts can sit clear of it.

export function publishHeight(part: HTMLElement, target: HTMLElement, variableName: `--${string}`): void {
  if (typeof ResizeObserver === 'undefined') {
    return;
  }
  const observer = new ResizeObserver(() => {
    // A hidden part takes no room.
    const height = part.hidden ? 0 : part.getBoundingClientRect().height;
    target.style.setProperty(variableName, `${Math.ceil(height)}px`);
  });
  observer.observe(part);
}
