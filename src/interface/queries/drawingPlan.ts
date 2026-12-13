// What the tag beside the finger says about the plan the map is showing:
// how many tiles, what it costs (or gives back), what it snaps onto, and
// why it stops short of the finger, all read from the rules' own plan.
// Because lifting the finger builds, this is read during the drag.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { RoadRoutePreview, RouteNoteKind, TrackRoutePreview, TransportPreview } from '../../presentation';
import { previewRemoval, previewStation, type GameState } from '../../simulation';
import { refusalWords, roadRefusalWords, trackRefusalWords } from '../feedback/refusalWords';
import { dragTagText, routeNoteText, routeStopText, stationRefusalText, trackRemovalRefusalText } from '../text';

export interface PlanFigures {
  /** Tiles to be laid or taken up; null for a station. */
  readonly lengthTiles: number | null;
  /** What it costs to build; empty for removals. */
  readonly cost: ResourceAmounts;
  /** What comes back for a removal; empty when building. */
  readonly refund: ResourceAmounts;
  /** What the route snaps onto, in a few words ("closes the loop"); null when nothing to say. */
  readonly snapWords: string | null;
  /** Why it stops short, is cut back or cannot be done; shown in amber. Null when all is well. */
  readonly warning: string | null;
  /** True when lifting the finger (or "Build it") would build or take something up. */
  readonly willBuild: boolean;
  /** True when the plan waits for "Build it" or "Take it up" rather than a lifted finger. */
  readonly isWaiting: boolean;
}

/** The one note worth naming in the tag, most telling first. */
const notePriority: readonly RouteNoteKind[] = ['closesLoop', 'newBranch', 'joinsLine', 'joinsRoad', 'bridge', 'levelCrossing'];

const nothing: ResourceAmounts = {};

export function planFiguresOf(state: GameState, data: GameData, preview: TransportPreview): PlanFigures {
  switch (preview.tool) {
    case 'drawTrack':
    case 'drawRoad': {
      const plan = preview.plan;
      const notes = new Set(preview.notes.map((note) => note.kind));
      const mainNote = notePriority.find((kind) => notes.has(kind));
      return {
        lengthTiles: plan?.newTiles.length ?? null,
        cost: plan?.cost ?? nothing,
        refund: nothing,
        snapWords: mainNote === undefined ? null : routeNoteText[mainNote],
        warning: routeWarning(preview, data),
        willBuild: preview.willBuild,
        isWaiting: preview.stage === 'waitingToBuild',
      };
    }
    case 'removeTrack':
      return {
        lengthTiles: preview.plan.tilesToRemove.length,
        cost: nothing,
        refund: preview.plan.refund,
        snapWords: null,
        warning: preview.plan.refusal !== null ? trackRemovalRefusalText[preview.plan.refusal.reason] : preview.plan.tilesToRemove.length === 0 ? dragTagText.nothingToRemove : null,
        willBuild: preview.plan.refusal === null && preview.plan.tilesToRemove.length > 0,
        isWaiting: preview.isWaiting,
      };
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

/** The router's reason it stops short, else the rules' reason nothing can be built, else a nudge to drag further. */
function routeWarning(preview: TrackRoutePreview | RoadRoutePreview, data: GameData): string | null {
  if (preview.stop !== null) {
    return routeStopText[preview.stop.reason];
  }
  if (preview.plan === null) {
    return null;
  }
  if (!preview.plan.isBuildable) {
    return planRefusalWords(preview, data);
  }
  return preview.willBuild ? null : dragTagText.tooShort;
}

function planRefusalWords(preview: TrackRoutePreview | RoadRoutePreview, data: GameData): string | null {
  if (preview.tool === 'drawTrack') {
    const refusal = preview.plan?.refusals[0];
    return refusal === undefined ? null : trackRefusalWords(refusal, data);
  }
  const refusal = preview.plan?.refusals[0];
  return refusal === undefined ? null : roadRefusalWords(refusal, data);
}
