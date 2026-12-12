// Interface sounds heard straight from the page, with no code in the
// interface's components: one delegated listener taps every button pressed,
// and one observer hears panels open and close by their `hidden` attribute.
// A tap gives way to any more meaningful sound the same press caused (a
// panel opening, a building placed), so a press is never heard twice.

/** Anything the player presses in the interface. */
const pressableSelector = 'button, [role="button"], [role="tab"], summary, input, select, .build-card';
/** The panels whose opening and closing is heard. */
const panelSelector = '.modal-layer, [data-testid="inspection-panel"], [data-testid="build-tray"]';

export interface DomSoundCallbacks {
  /** A press that nothing more meaningful answered. */
  tap(): void;
  panelOpened(): void;
  panelClosed(): void;
}

/**
 * Listens to the interface's element. `lastMeaningfulSoundAt` says when any
 * other interface sound last played (performance.now() milliseconds), so a
 * tap can give way to it. Returns a function that stops listening.
 */
export function listenToInterfaceElement(root: HTMLElement, callbacks: DomSoundCallbacks, lastMeaningfulSoundAt: () => number): () => void {
  const onPress = (event: Event) => {
    if (!(event.target instanceof Element) || event.target.closest(pressableSelector) === null) {
      return;
    }
    const pressedAt = performance.now();
    // The press's own handlers run after this capturing listener; wait for them to make their sound first.
    window.setTimeout(() => {
      if (lastMeaningfulSoundAt() < pressedAt) {
        callbacks.tap();
      }
    }, 0);
  };
  // Capturing, because the interface's buttons stop their clicks from bubbling.
  root.addEventListener('click', onPress, { capture: true });

  const panels = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      const target = mutation.target;
      if (target instanceof HTMLElement && target.matches(panelSelector) && (mutation.oldValue !== null) !== target.hidden) {
        if (target.hidden) {
          callbacks.panelClosed();
        } else {
          callbacks.panelOpened();
        }
      }
    }
  });
  panels.observe(root, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true, subtree: true });

  return () => {
    root.removeEventListener('click', onPress, { capture: true });
    panels.disconnect();
  };
}
