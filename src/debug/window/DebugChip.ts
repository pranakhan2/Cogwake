// The small "DEBUG" chip that stays on screen while the debug mode is on.
// It shows the frame rate and whether a debug tool has changed the world,
// and a tap on it opens (or hides) the debug window.

import { shieldMapFromPointerEvents } from '../../interface/dom/pointerShield';
import { button, element, setTextIfChanged } from './dom';

export class DebugChip {
  readonly element: HTMLButtonElement;
  private readonly detail = element('span', 'debug-chip__detail', '');

  constructor(onPress: () => void) {
    this.element = button('debug-chip', [element('span', 'debug-chip__name', 'DEBUG'), this.detail], onPress);
    this.element.setAttribute('aria-label', 'Debug mode is on; open the debug window');
    shieldMapFromPointerEvents(this.element);
  }

  show(framesPerSecond: number, isDebugModified: boolean): void {
    setTextIfChanged(this.detail, `${framesPerSecond.toFixed(0)} fps${isDebugModified ? ' · MODIFIED' : ''}`);
  }
}
