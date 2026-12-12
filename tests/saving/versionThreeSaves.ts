// Version 3 saves for the upgrade tests, made from a game of today: the
// version 4 and 5 fields taken out, and station buildings, free track and train
// lines put in the shape version 3 stored them.

import type { Building, GameState, TileCoordinate } from '../../src/simulation';

/** A version 3 state: what version 4 added is gone; track segments and train lines are as given (none by default). */
export function versionThreeSave(state: GameState, trackSegments: Record<string, unknown> = {}, trainLines: Record<string, unknown> = {}) {
  const { railways: _railways, roads: _roads, carts: _carts, works: _works, heights: _heights, waterways: _waterways, naturalResources: _naturalResources, ...old } = structuredClone(state);
  return { ...old, trackSegments, trainLines };
}

/** Puts a version 3 station building on the tile (as the old game did: a building like any other). */
export function addOldStation(state: GameState, id: string, tile: TileCoordinate, storage: Building['storage']): void {
  const islandId = state.map.tiles[tile.row * state.map.widthTiles + tile.column]?.islandId ?? '';
  const station = { id, kind: 'station', tile, islandId, storage, assignedWorkerIds: [], production: null, housing: null, construction: null };
  state.buildings[id] = station as unknown as Building;
  const index = tile.row * state.map.widthTiles + tile.column;
  const mapTile = state.map.tiles[index];
  if (mapTile !== undefined) {
    state.map.tiles[index] = { ...mapTile, buildingId: id };
  }
}

/** The old chain's milestone ids, in order. */
export const oldMilestoneIds = ['firstTimber', 'aRoofAndAMeal', 'ironHorse', 'setSail', 'foothold', 'firstPour'];
