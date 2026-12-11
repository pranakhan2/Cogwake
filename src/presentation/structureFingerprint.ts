// A cheap way to notice, every frame, that buildings or sea routes were
// added or removed, without the simulation having to announce it. Any new
// entity takes a fresh id number and any removal lowers a count, so the
// fingerprint changes whenever the structure of the world does. Railways and
// roads are watched by the TransportLayer, which knows their layout.

import type { GameState, TileCoordinate } from '../simulation';

export function structureFingerprint(state: GameState): string {
  return [
    state.nextEntityNumber,
    countKeys(state.buildings),
    countKeys(state.seaRoutes),
  ].join(':');
}

function countKeys(record: Readonly<Record<string, unknown>>): number {
  let count = 0;
  for (const key in record) {
    if (Object.hasOwn(record, key)) {
      count += 1;
    }
  }
  return count;
}

/** Row-major indices of every tile a building stands on, and of the tiles given (under track and roads). */
export function occupiedTileIndices(state: GameState, transportTiles: readonly TileCoordinate[]): Set<number> {
  const width = state.map.widthTiles;
  const occupied = new Set<number>();
  for (const building of Object.values(state.buildings)) {
    occupied.add(building.tile.row * width + building.tile.column);
  }
  for (const tile of transportTiles) {
    occupied.add(tile.row * width + tile.column);
  }
  return occupied;
}

/**
 * Row-major indices of the tiles just in front of each building (to the
 * south, where doors face), kept clear of trees and bushes so no tree stands
 * in a doorway or hides a building's face from the camera.
 */
export function buildingFrontageTileIndices(state: GameState): Set<number> {
  const { widthTiles, heightTiles } = state.map;
  const frontage = new Set<number>();
  for (const building of Object.values(state.buildings)) {
    const frontRow = building.tile.row + 1;
    if (frontRow < heightTiles) {
      frontage.add(frontRow * widthTiles + building.tile.column);
    }
  }
  return frontage;
}
