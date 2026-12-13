// How many of each kind of thing the world holds, for the performance tab:
// the numbers that frame and tick times grow with.

import type { GameState } from '../../simulation';
import { everyTrackTile } from '../../simulation';
import { buildingsOf, constructionOf, seaRoutesOf, workersOf } from '../state/stateAccess';
import { cartsOf, railwaysOf, stationsOf, trainsOf, worksOf } from '../state/transportAccess';

export interface EntityCounts {
  readonly buildings: number;
  readonly constructionSites: number;
  readonly workers: number;
  readonly railways: number;
  readonly trackTiles: number;
  readonly stations: number;
  readonly trains: number;
  readonly roadTiles: number;
  readonly carts: number;
  readonly works: number;
  readonly ships: number;
}

export function countEntities(state: GameState): EntityCounts {
  const buildings = buildingsOf(state);
  const railways = railwaysOf(state);
  return {
    buildings: buildings.length,
    constructionSites: buildings.filter((building) => constructionOf(building) !== null).length,
    workers: workersOf(state).length,
    railways: railways.length,
    trackTiles: railways.reduce((total, railway) => total + everyTrackTile(railway).length, 0),
    stations: stationsOf(state).length,
    trains: trainsOf(state).length,
    roadTiles: Object.keys(state.roads?.tilesByKey ?? {}).length,
    carts: cartsOf(state).length,
    works: worksOf(state).length,
    ships: seaRoutesOf(state).length,
  };
}
