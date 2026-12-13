// The drawing bar's line of help: how to draw and how to pan the map while
// a tool claims one-finger drags. It shows until the player has built or
// taken something up once, which is remembered in localStorage. Placing a
// station leaves drags away from the track to the map, so its help says so;
// the removing tools say what to tap or drag instead of how to draw.

import { drawingBarText, transportToolWords } from '../text';
import type { DrawingToolKind } from './TransportToolController';

const helpSeenStorageKey = 'cogwake.drawingHelpSeen';

export function drawingHelpLine(tool: DrawingToolKind): string {
  if (hasSeenHelp()) {
    return '';
  }
  if (tool === 'placeStation') {
    return `${transportToolWords.placeStation.howTo} ${drawingBarText.panWhilePlacing}`;
  }
  const panning = usesTouch() ? drawingBarText.panByTouch : drawingBarText.panByMouse;
  const isRemoving = tool === 'remove' || tool === 'removeTrack' || tool === 'removeRoad';
  return `${isRemoving ? transportToolWords[tool].howTo : drawingBarText.firstUseHint} ${panning}`;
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
