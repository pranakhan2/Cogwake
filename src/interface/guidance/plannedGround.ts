// The home island's ground as it will be once the planned loop and its two
// stations are down: track where the loop will run (carts cross it but never
// run along it, and nobody enters a building from it) and a platform on each
// planned station tile. Sites chosen now must still be served then, or the
// loop would cut off the lumber camp the card has just suggested. The plan
// follows from the track and stations on the ground as it stands, so the
// planned grid is remembered with the grid it was made from.

import type { GameData } from '../../game-data';
import { gridWithPlacesAt, travelGridOf, withPlannedTrack, type GameState, type IslandId, type TravelGrid } from '../../simulation';
import { homeIslandId, railwayOn } from './islandFacts';
import { plannedLoopTiles, plannedStationTiles } from './keptClear';

const plannedByStandingGrid = new WeakMap<TravelGrid, TravelGrid>();

export function plannedGridOf(state: GameState, data: GameData, islandId: IslandId): TravelGrid {
  const loop = islandId === homeIslandId ? plannedLoopTiles(state, data) : [];
  const standing = travelGridOf(state, data, islandId);
  if (loop.length === 0) {
    return standing;
  }
  const known = plannedByStandingGrid.get(standing);
  if (known !== undefined) {
    return known;
  }
  const standingKeys = new Set(Object.values(railwayOn(state, islandId)?.stations ?? {}).map((station) => `${station.tile.column},${station.tile.row}`));
  const stationsToCome = plannedStationTiles(state, data).filter((tile) => !standingKeys.has(`${tile.column},${tile.row}`));
  const planned = withPlannedTrack(gridWithPlacesAt(state, data, islandId, stationsToCome), loop);
  plannedByStandingGrid.set(standing, planned);
  return planned;
}
