// What the tag beside the finger says about the plan the map is showing:
// how many new tiles, what it costs (or gives back), what it snaps onto
// (for track: whether its line will wake once built, or why it cannot), and
// why it stops short of the finger, all read from the rules' own plan. Because lifting the finger
// builds, this is read during the drag.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { RoadRoutePreview, RouteNoteKind, TrackRoutePreview, TransportPreview } from '../../presentation';
import { mostStoredOnIsland, previewRemoval, previewStation, type GameState } from '../../simulation';
import { amountsAsList, describeAmounts } from './affordability';
import { refusalWords, roadRefusalWords, trackRefusalWords, wakingRefusalWords } from '../feedback/refusalWords';
import { dragTagText, routeBeyondTheStoresText, routeNoteText, routeStopText, stationRefusalText, wakingOutlookText } from '../text';

export interface PlanFigures {
  /** Tiles to be laid or taken up; null for a station. */
  readonly lengthTiles: number | null;
  /** What it costs to build; empty for removals. */
  readonly cost: ResourceAmounts;
  /** What comes back for a removal; empty when building. */
  readonly refund: ResourceAmounts;
  /** What the route snaps onto, in a few words ("rejoins the line"), or for track what its line will do once built; null when nothing to say. */
  readonly snapWords: string | null;
  /** Why it stops short, is cut back or cannot be done; shown in amber. Null when all is well. */
  readonly warning: string | null;
  /** True when lifting the finger (or "Build it") would build or take something up. */
  readonly willBuild: boolean;
  /** True when the plan waits for "Build it" or "Take it up" rather than a lifted finger. */
  readonly isWaiting: boolean;
}

/** The one note worth naming in the tag, most telling first. */
const notePriority: readonly RouteNoteKind[] = ['closesLoop', 'rejoinsTrack', 'leavesTrack', 'joinsRoad', 'bridge', 'levelCrossing'];

const nothing: ResourceAmounts = {};

export function planFiguresOf(state: GameState, data: GameData, preview: TransportPreview): PlanFigures {
  switch (preview.tool) {
    case 'drawTrack':
    case 'drawRoad': {
      const plan = preview.plan;
      const notes = new Set(preview.notes.map((note) => note.kind));
      const mainNote = notePriority.find((kind) => notes.has(kind));
      const noteWords = mainNote === undefined ? null : routeNoteText[mainNote];
      return {
        lengthTiles: plan?.newTiles.length ?? null,
        cost: plan?.cost ?? nothing,
        refund: nothing,
        snapWords: preview.tool === 'drawTrack' ? (outlookWords(preview) ?? noteWords) : noteWords,
        warning: routeWarning(preview, state, data),
        willBuild: preview.willBuild,
        isWaiting: preview.stage === 'waitingToBuild',
      };
    }
    case 'removeRoad':
      return {
        lengthTiles: preview.plan.tilesToRemove.length,
        cost: nothing,
        refund: preview.plan.refund,
        snapWords: null,
        warning: preview.plan.tilesToRemove.length === 0 ? dragTagText.nothingToRemove : null,
        willBuild: preview.plan.tilesToRemove.length > 0,
        isWaiting: preview.isWaiting,
      };
    case 'remove': {
      const removal = previewRemoval(state, data, preview.target);
      const refusal = removal?.refusal ?? null;
      return {
        lengthTiles: null,
        cost: nothing,
        refund: removal?.refund ?? nothing,
        snapWords: dragTagText.tapAgainToRemove,
        warning: refusal === null ? null : refusalWords(refusal, data),
        willBuild: removal !== null && refusal === null,
        isWaiting: true,
      };
    }
    case 'placeStation': {
      const stationPreview = previewStation(state, data, preview.tile);
      const shortfall = Object.keys(stationPreview.missingResources).length > 0 ? refusalWords({ reason: 'cannotAfford', missingResources: stationPreview.missingResources }, data) : null;
      return {
        lengthTiles: null,
        cost: stationPreview.cost,
        refund: nothing,
        snapWords: null,
        warning: preview.refusal === null ? shortfall : stationRefusalText[preview.refusal],
        willBuild: preview.refusal === null && shortfall === null,
        isWaiting: false,
      };
    }
  }
}

/** Whether a buildable stretch's line wakes once built, or stays dormant; null when it cannot be built. */
function outlookWords(preview: TrackRoutePreview): string | null {
  const outlook = preview.plan?.isBuildable === true ? preview.plan.outlook : null;
  switch (outlook?.kind) {
    case 'wakes':
      return outlook.isFirstLoop ? wakingOutlookText.wakesFirstLoop : wakingOutlookText.wakesSideLoop;
    case 'staysDormant':
      return wakingOutlookText.staysDormant;
    default:
      return null;
  }
}

/**
 * The router's reason it stops short, else the rules' reason nothing can be
 * built, else (for track) why its closed line cannot wake, else a nudge to
 * drag further.
 */
function routeWarning(preview: TrackRoutePreview | RoadRoutePreview, state: GameState, data: GameData): string | null {
  if (preview.stop !== null) {
    return beyondTheStoresWords(preview, state, data) ?? routeStopText[preview.stop.reason];
  }
  if (preview.plan === null) {
    return null;
  }
  if (!preview.plan.isBuildable) {
    return planRefusalWords(preview, data);
  }
  if (preview.tool === 'drawTrack' && preview.plan.outlook?.kind === 'cannotWake') {
    return wakingRefusalWords(preview.plan.outlook.refusal);
  }
  return preview.willBuild ? null : dragTagText.tooShort;
}

/** Where the whole route costs more than full stores hold, waiting would never pay for it: say to lay it in parts. */
function beyondTheStoresWords(preview: TrackRoutePreview | RoadRoutePreview, state: GameState, data: GameData): string | null {
  const wholeCost = preview.stop?.wholeCost;
  const islandId = preview.plan?.islandId ?? null;
  if (wholeCost === undefined || islandId === null) {
    return null;
  }
  const mostStored = mostStoredOnIsland(state, data, islandId);
  const isBeyond = Object.values(wholeCost).some((amount) => (amount ?? 0) > mostStored);
  return isBeyond ? routeBeyondTheStoresText(describeAmounts(amountsAsList(wholeCost, data), data), mostStored) : null;
}

function planRefusalWords(preview: TrackRoutePreview | RoadRoutePreview, data: GameData): string | null {
  if (preview.tool === 'drawTrack') {
    const refusal = preview.plan?.refusals[0];
    return refusal === undefined ? null : trackRefusalWords(refusal, data);
  }
  const refusal = preview.plan?.refusals[0];
  return refusal === undefined ? null : roadRefusalWords(refusal, data);
}
