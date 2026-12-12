// What a careful player checks on the reach overlay before placing a
// building: that it does not cut anything off (see the simulation's
// siteCutOffs, which the goal card uses too), counting the stations they
// plan as already standing.

import { gameData } from '../../src/game-data';
import { gridWithPlacesAt as simulationGridWithPlacesAt, siteCutOffTest, type TileCoordinate } from '../../src/simulation';
import type { TravelGrid } from '../../src/simulation/roads/travelGrid';
import type { PlaythroughGame } from './playthroughGame';

/** A test for sites on the island: true if a building on the tile would leave something cut off. */
export function cutOffTest(game: PlaythroughGame, islandId: string): (tile: TileCoordinate) => boolean {
  return siteCutOffTest(game.state, gameData, islandId, game.plannedStationTiles);
}

/** The island's travel grid with planned buildings standing on the tiles (track already there stays track). */
export function gridWithPlacesAt(game: PlaythroughGame, islandId: string, placeTiles: readonly TileCoordinate[]): TravelGrid {
  return simulationGridWithPlacesAt(game.state, gameData, islandId, placeTiles);
}
