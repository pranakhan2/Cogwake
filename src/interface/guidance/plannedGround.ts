// The home island's ground as it will be once the planned loop and its two
// stations are down: track where the loop will run (carts cross it but never
// run along it, and nobody enters a building from it) and a platform on each
// planned station tile. Sites chosen now must still be served then, or the
// first stretch of track would cut off the lumber camp the card has just
// suggested.

import type { GameData } from '../../game-data';
import { gridWithPlacesAt, travelGridOf, withPlannedTrack, type GameState, type IslandId, type TravelGrid } from '../../simulation';
import { homeIslandId, railwayOn } from './islandFacts';
import { plannedLoopTiles, plannedStationTiles } from './keptClear';

export function plannedGridOf(state: GameState, data: GameData, islandId: IslandId): TravelGrid {
  const loop = islandId === homeIslandId ? plannedLoopTiles(state, data) : [];
  if (loop.length === 0) {
    return travelGridOf(state, data, islandId);
  }
  const standingKeys = new Set(Object.values(railwayOn(state, islandId)?.stations ?? {}).map((station) => `${station.tile.column},${station.tile.row}`));
  const stationsToCome = plannedStationTiles(state, data).filter((tile) => !standingKeys.has(`${tile.column},${tile.row}`));
  return withPlannedTrack(gridWithPlacesAt(state, data, islandId, stationsToCome), loop);
}
