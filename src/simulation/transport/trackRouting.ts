// Where new track may run between two stations, and the route it takes.
//
// Track is laid over land tiles of the stations' island, in edge steps only,
// along the gentlest path (see gentlestPathSearch). It never runs over a
// building other than the two stations it joins.
//
// Crossing rule: the track art has straights and curves but no junctions, so
// lines never share rails. New track may cross existing track only at a right
// angle, straight over a straight piece, making a level crossing; it may not
// bend there, and a tile that already holds a curve or a crossing is closed
// to it. Stations are exempt: any number of lines may meet at a station.

import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import { isSameTile, tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { findGentlestPath } from './gentlestPathSearch';

/**
 * The track already on a tile between stations: a straight running east to
 * west (along a row) or north to south (along a column), or a curve or
 * crossing, which no further track may touch.
 */
type ExistingTrack = 'straightAlongRow' | 'straightAlongColumn' | 'closed';

/** The tiles of a new track route from one station to the other inclusive, or null if none exists. */
export function routeTrackBetween(
  state: GameState,
  fromStationId: BuildingId,
  toStationId: BuildingId,
): TileCoordinate[] | null {
  const fromStation = state.buildings[fromStationId];
  const toStation = state.buildings[toStationId];
  if (fromStation === undefined || toStation === undefined) {
    return null;
  }
  const existingTrack = existingTrackByTile(state);
  const isEndStation = (tile: TileCoordinate) => isSameTile(tile, fromStation.tile) || isSameTile(tile, toStation.tile);
  return findGentlestPath({
    map: state.map,
    startTiles: [fromStation.tile],
    isDestination: (tile) => isSameTile(tile, toStation.tile),
    mayEnter: (tile, stepDirection) =>
      isEndStation(tile) ||
      (isFreeLandOfIsland(state, tile, fromStation.islandId) &&
        mayCrossExistingTrack(existingTrack.get(tileKey(tile)), stepDirection)),
    mayBendOn: (tile) => isEndStation(tile) || !existingTrack.has(tileKey(tile)),
  });
}

function isFreeLandOfIsland(state: GameState, coordinate: TileCoordinate, islandId: string): boolean {
  const tile = tileAt(state.map, coordinate);
  return tile !== null && tile.islandId === islandId && tile.buildingId === null;
}

/** New track may enter a tile with track on it only by stepping straight across that track. */
function mayCrossExistingTrack(existing: ExistingTrack | undefined, stepDirection: TileCoordinate): boolean {
  switch (existing) {
    case undefined:
      return true;
    case 'straightAlongRow':
      return stepDirection.column === 0;
    case 'straightAlongColumn':
      return stepDirection.row === 0;
    case 'closed':
      return false;
  }
}

/** Every tile between stations that already carries track, with what lies on it. */
function existingTrackByTile(state: GameState): Map<string, ExistingTrack> {
  const existingTrack = new Map<string, ExistingTrack>();
  for (const segment of Object.values(state.trackSegments)) {
    for (let index = 1; index < segment.tiles.length - 1; index += 1) {
      const before = segment.tiles[index - 1];
      const tile = segment.tiles[index];
      const after = segment.tiles[index + 1];
      if (before === undefined || tile === undefined || after === undefined) {
        continue;
      }
      const key = tileKey(tile);
      const piece = pieceShape(before, after);
      existingTrack.set(key, existingTrack.has(key) ? 'closed' : piece);
    }
  }
  return existingTrack;
}

function pieceShape(before: TileCoordinate, after: TileCoordinate): ExistingTrack {
  if (before.row === after.row) {
    return 'straightAlongRow';
  }
  if (before.column === after.column) {
    return 'straightAlongColumn';
  }
  return 'closed';
}

function tileKey(tile: TileCoordinate): string {
  return `${tile.column},${tile.row}`;
}
