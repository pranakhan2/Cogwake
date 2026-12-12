// The drawing bar's line of help: how to draw and how to pan the map while
// a tool claims one-finger drags. It shows until the player has built or
// removed something once, which is remembered in localStorage. Placing a
// station leaves one-finger drags to the map, so its help says so instead.

import { drawingBarText } from '../text';
import type { DrawingToolKind } from './TransportToolController';

const helpSeenStorageKey = 'cogwake.drawingHelpSeen';

export function drawingHelpLine(tool: DrawingToolKind): string {
  if (tool === 'placeStation') {
    return drawingBarText.panWhilePlacing;
  }
  if (hasSeenHelp()) {
    return '';
  }
  return `${drawingBarText.firstUseHint} ${usesTouch() ? drawingBarText.panByTouch : drawingBarText.panByMouse}`;
}

export function rememberHelpSeen(): void {
  try {
    window.localStorage.setItem(helpSeenStorageKey, 'yes');
  } catch {
    // Private browsing may refuse storage; the help then simply shows again next time.
  }
}

function hasSeenHelp(): boolean {
  try {
    return window.localStorage.getItem(helpSeenStorageKey) === 'yes';
  } catch {
    return false;
  }
}

/** A coarse pointer (a finger) as the main input: an iPad or a phone. */
function usesTouch(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}
