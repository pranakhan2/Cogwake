// Starts a new game: generates the world from a seed (map, waterways and
// heights) and places the home island's pre-stocked depot on the site
// generation chose for it. Islands start with no railway, roads, carts or
// works, and the land with every forest, rock, ore and field tile full.

import { gameData as defaultGameData, type GameData } from '../../game-data';
import { storeInBuilding } from '../economy/buildingStorage';
import { constructBuilding } from '../economy/constructBuilding';
import type { GameState } from '../GameState';
import { createUntouchedNaturalResources } from '../naturalResources/naturalResourceState';
import { createEmptyCartFleet } from '../roads/cartState';
import { createEmptyRoadNetwork } from '../roads/roadState';
import { emptyStatistics } from '../statistics';
import { generateWorld, type GeneratedWorld } from './generateWorld';
import { SeededRandom } from './SeededRandom';

export function createNewGame(seed: number, data: GameData = defaultGameData): GameState {
  return startGameOn(generateWorld(seed, data), seed, data);
}

/** A new game on a world already generated from the seed. */
export function startGameOn(world: GeneratedWorld, seed: number, data: GameData): GameState {
  const state: GameState = {
    seed,
    tick: 0,
    nextEntityNumber: 1,
    randomState: playRandomStateFor(seed),
    map: world.map,
    heights: world.heights,
    waterways: world.waterways,
    islands: world.islands,
    buildings: {},
    workers: {},
    railways: {},
    roads: createEmptyRoadNetwork(),
    carts: createEmptyCartFleet(),
    works: {},
    seaRoutes: {},
    naturalResources: createUntouchedNaturalResources(),
    progression: {
      completedMilestoneIds: [],
      currentMilestoneProgress: null,
      countsWhenMilestoneBegan: emptyStatistics(),
    },
    statistics: emptyStatistics(),
  };
  const depot = constructBuilding(state, data, 'depot', world.homeDepotTile);
  storeInBuilding(depot, data.homeDepotStartingStock, data);
  return state;
}

/**
 * Play draws from a different stream than world generation, so tuning the
 * generator does not change what happens during play.
 */
export function playRandomStateFor(seed: number): number {
  const playStreamMixer = 0x5bd1e995;
  return new SeededRandom((seed ^ playStreamMixer) >>> 0).currentState();
}
