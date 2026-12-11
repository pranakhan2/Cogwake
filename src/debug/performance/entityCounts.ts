// How many of each kind of thing the world holds, for the performance tab:
// the numbers that frame and tick times grow with.

import type { GameState } from '../../simulation';
import {
  buildingsOf,
  constructionOf,
  railwaysOf,
  seaRoutesOf,
  trackSegmentsOf,
  trainLinesOf,
  workersOf,
} from '../state/stateAccess';

export interface EntityCounts {
  readonly buildings: number;
  readonly constructionSites: number;
  readonly workers: number;
  readonly trainLines: number;
  readonly ships: number;
  readonly trackTiles: number;
  readonly railways: number;
}

export function countEntities(state: GameState): EntityCounts {
  const buildings = buildingsOf(state);
  return {
    buildings: buildings.length,
    constructionSites: buildings.filter((building) => constructionOf(building) !== null).length,
    workers: workersOf(state).length,
    trainLines: trainLinesOf(state).length,
    ships: seaRoutesOf(state).length,
    trackTiles: trackSegmentsOf(state).reduce((total, segment) => total + (segment.tiles?.length ?? 0), 0),
    railways: Object.keys(railwaysOf(state)).length,
  };
}
