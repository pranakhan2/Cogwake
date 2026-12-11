// Starts a new game: generates the world from a seed and places the home
// island's pre-stocked depot near its centre.

import { gameData as defaultGameData, type GameData } from '../../game-data';
import { storeInBuilding } from '../economy/buildingStorage';
import { constructBuilding } from '../economy/constructBuilding';
import type { GameState } from '../GameState';
import { emptyStatistics } from '../statistics';
import { generateWorld, islandIdFor } from './generateWorld';
import { SeededRandom } from './SeededRandom';
import { allCoordinatesOf, tileAt } from './tileMap';
import type { TileCoordinate, TileMap } from './worldState';

export function createNewGame(seed: number, data: GameData = defaultGameData): GameState {
  const world = generateWorld(seed, data);
  const state: GameState = {
    seed,
    tick: 0,
    nextEntityNumber: 1,
    randomState: playRandomStateFor(seed),
    map: world.map,
    islands: world.islands,
    buildings: {},
    workers: {},
    trackSegments: {},
    trainLines: {},
    seaRoutes: {},
    progression: {
      completedMilestoneIds: [],
      currentMilestoneProgress: null,
      countsWhenMilestoneBegan: emptyStatistics(),
    },
    statistics: emptyStatistics(),
  };
  placeHomeDepot(state, data);
  return state;
}

/**
 * Play draws from a different stream than world generation, so tuning the
 * generator does not change what happens during play.
 */
function playRandomStateFor(seed: number): number {
  const playStreamMixer = 0x5bd1e995;
  return new SeededRandom((seed ^ playStreamMixer) >>> 0).currentState();
}

function placeHomeDepot(state: GameState, data: GameData): void {
  const homeIsland = state.islands[islandIdFor('home')];
  if (homeIsland === undefined) {
    throw new Error('World generation produced no home island');
  }
  const site = nearestTileWhereDepotFits(state.map, homeIsland.centreTile, data);
  const depot = constructBuilding(state, data, 'depot', site);
  storeInBuilding(depot, data.homeDepotStartingStock, data);
}

function nearestTileWhereDepotFits(map: TileMap, centre: TileCoordinate, data: GameData): TileCoordinate {
  const allowedTerrain = data.buildings.depot.allowedTerrain;
  const sites = allCoordinatesOf(map).filter((coordinate) => {
    const tile = tileAt(map, coordinate);
    return tile !== null && tile.islandId === islandIdFor('home') && allowedTerrain.includes(tile.terrain);
  });
  const distanceFromCentre = (coordinate: TileCoordinate) =>
    Math.hypot(coordinate.column - centre.column, coordinate.row - centre.row);
  // Sorting is stable, so equally near sites keep row-by-row order: deterministic.
  const [nearest] = [...sites].sort((first, second) => distanceFromCentre(first) - distanceFromCentre(second));
  if (nearest === undefined) {
    throw new Error('The home island has no tile a depot can stand on');
  }
  return nearest;
}
