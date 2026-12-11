// Where new track may run between two stations, and the route it takes.
//
// Track is laid over land tiles of the stations' island, in edge steps only,
// along the gentlest path (see gentlestPathSearch). It never runs over a
// building other than the two stations it joins.
//
// Sharing and crossing rule: the track art has straights and curves but no
// junctions, so new track may pass over a tile that already carries track
// only by running straight through it, and only if every piece already on
// that tile is a straight too. Running along the same straight shares the
// rails; running across it at a right angle makes a level crossing. New track
// never bends on, or bends onto, a tile that already has track, and never
// enters a tile where existing track curves. Stations are exempt: any number
// of lines may meet at a station tile.

import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import { isSameTile, tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { findGentlestPath } from './gentlestPathSearch';

/** How the existing track on a tile is shaped, looking at every segment that crosses it. */
type ExistingTrackShape = 'straightOnly' | 'includesCurve';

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
  const existingTrack = shapesOfExistingTrack(state);
  const isEndStation = (tile: TileCoordinate) => isSameTile(tile, fromStation.tile) || isSameTile(tile, toStation.tile);
  return findGentlestPath({
    map: state.map,
    startTiles: [fromStation.tile],
    isDestination: (tile) => isSameTile(tile, toStation.tile),
    mayEnter: (tile) => isEndStation(tile) || mayLayTrackOver(state, tile, fromStation.islandId, existingTrack),
    mayBendOn: (tile) => isEndStation(tile) || !existingTrack.has(tileKey(tile)),
  });
}

function mayLayTrackOver(
  state: GameState,
  coordinate: TileCoordinate,
  islandId: string,
  existingTrack: ReadonlyMap<string, ExistingTrackShape>,
): boolean {
  const tile = tileAt(state.map, coordinate);
  if (tile === null || tile.islandId !== islandId || tile.buildingId !== null) {
    return false;
  }
  return existingTrack.get(tileKey(coordinate)) !== 'includesCurve';
}

/** Every tile between stations that already carries track, with the shape of the pieces on it. */
function shapesOfExistingTrack(state: GameState): Map<string, ExistingTrackShape> {
  const shapes = new Map<string, ExistingTrackShape>();
  for (const segment of Object.values(state.trackSegments)) {
    for (let index = 1; index < segment.tiles.length - 1; index += 1) {
      const before = segment.tiles[index - 1];
      const tile = segment.tiles[index];
      const after = segment.tiles[index + 1];
      if (before === undefined || tile === undefined || after === undefined) {
        continue;
      }
      const key = tileKey(tile);
      const isStraight = before.column === after.column || before.row === after.row;
      if (!isStraight || shapes.get(key) === 'includesCurve') {
        shapes.set(key, 'includesCurve');
      } else {
        shapes.set(key, 'straightOnly');
      }
    }
  }
  return shapes;
}

function tileKey(tile: TileCoordinate): string {
  return `${tile.column},${tile.row}`;
}
