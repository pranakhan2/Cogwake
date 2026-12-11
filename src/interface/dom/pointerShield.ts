// Keeps taps, drags and wheel turns on an interface panel from reaching the
// map. The overlay itself lets pointer events through (CSS
// `pointer-events: none`), so empty space still pans the map; each panel
// opts back in and stops its events here, in case the world view listens on
// the window or document rather than on its own canvas.

const eventsThatMustNotReachTheMap = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'mousedown',
  'mousemove',
  'mouseup',
  'touchstart',
  'touchmove',
  'touchend',
  'wheel',
  'contextmenu',
  'gesturestart',
] as const;

export function shieldMapFromPointerEvents(panel: HTMLElement): void {
  panel.classList.add('takes-pointer');
  for (const eventName of eventsThatMustNotReachTheMap) {
    panel.addEventListener(eventName, (event) => event.stopPropagation(), { passive: true });
  }
}
