// A worker's workplace is a building, or works they are building as one of
// the crew. Commuting, job assignment and settlement ask the same questions of
// both: does it still exist, which island is it on, and where do its workers go.

import type { IslandId, WorkplaceId } from '../entityIds';
import type { GameState } from '../GameState';
import { worksSiteTile } from '../works/worksSite';
import type { TileCoordinate } from '../world/worldState';

/** Somewhere a journey can end: a home, a workplace, or works. */
export interface WorkSite {
  readonly id: WorkplaceId;
  readonly islandId: IslandId;
  readonly tile: TileCoordinate;
}

/** The building or works with this id, as a place to travel to; null if it is gone (or works have no site). */
export function workSiteOf(state: GameState, id: WorkplaceId): WorkSite | null {
  const building = state.buildings[id];
  if (building !== undefined) {
    return building;
  }
  const works = state.works[id];
  const tile = works === undefined ? null : worksSiteTile(state, works);
  return works === undefined || tile === null ? null : { id: works.id, islandId: works.islandId, tile };
}

export function workplaceExists(state: GameState, id: WorkplaceId): boolean {
  return state.buildings[id] !== undefined || state.works[id] !== undefined;
}
