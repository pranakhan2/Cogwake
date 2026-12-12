// Arrow-key focus for a row, column or grid of buttons, so a keyboard player
// moves through the build dock and its tray as a finger would, and Tab
// leaves the group in one step (one button in the group is tabbable: the
// last one focused).

const stepsInARow: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

/**
 * Moves focus to the neighbour the key points at: left and right step along
 * the row, up and down a whole row of `columns` (pass 1 for a single row or
 * column, where every arrow steps one), Home and End to the ends. True when
 * the key was one of these and focus moved; the caller then stops the event.
 */
export function focusNeighbourFor(event: KeyboardEvent, buttons: readonly HTMLElement[], columns: number): boolean {
  const current = buttons.findIndex((candidate) => candidate === document.activeElement);
  if (current < 0) {
    return false;
  }
  const target = targetIndex(event.key, current, buttons.length, columns);
  const next = target === null ? undefined : buttons[Math.min(buttons.length - 1, Math.max(0, target))];
  if (next === undefined) {
    return false;
  }
  next.focus();
  return true;
}

/** Makes only `current` reachable by Tab among the buttons. */
export function makeOnlyThisTabbable(buttons: readonly HTMLElement[], current: HTMLElement): void {
  for (const candidate of buttons) {
    candidate.tabIndex = candidate === current ? 0 : -1;
  }
}

function targetIndex(key: string, current: number, count: number, columns: number): number | null {
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return count - 1;
  }
  const rowStep = stepsInARow[key];
  if (rowStep !== undefined) {
    return current + rowStep;
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    return current + (key === 'ArrowUp' ? -1 : 1) * Math.max(1, columns);
  }
  return null;
}
