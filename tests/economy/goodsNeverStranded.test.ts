// Goods are never stranded (GAME_DESIGN.md section 8, "Roads, carts and
// walking"): a producer no hub in cart range will serve still has its goods
// fetched by a long haul from the nearest storehouse, so no island can be
// left needing a good it can no longer get.

import { describe, expect, it } from 'vitest';
import { gameData, type BuildingKind, type ResourceKind } from '../../src/game-data';
import { cartViewOf, createNewGame, findPlacementRefusal, type GameState, type TileCoordinate } from '../../src/simulation';
import { advanceCartSystem } from '../../src/simulation/economy/cartSystem';
import { secondsTo } from '../../src/simulation/roads/travelSearch';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { seedsForThisRun } from '../helpers/generatedWorlds';
import { addStation, layFinishedLoop, loopAlong, removeAllTrains } from '../helpers/railwayWorld';
import { build, createSmallWorld, runUntil, ticksIn } from '../helpers/smallWorld';
import { homeDepot } from '../helpers/testWorld';

const seeds = seedsForThisRun(Array.from({ length: 20 }, (_, index) => index + 1));
const cartRangeTiles = Math.floor(gameData.roads.carts.rangeSeconds * gameData.roads.carts.pace.offRoadTilesPerSecond);
/** However far the long haul, a full store is fetched within this many game seconds. */
const longHaulAllowanceSeconds = 900;

const producedHere: readonly { readonly kind: BuildingKind; readonly resource: ResourceKind }[] = [
  { kind: 'lumberCamp', resource: 'wood' },
  { kind: 'quarry', resource: 'stone' },
  { kind: 'farm', resource: 'food' },
];

/** Sites on the home island where the building may stand (money aside) that a cart from the depot can get to, farthest first. */
function reachableSitesFarthestFirst(state: GameState, kind: BuildingKind): TileCoordinate[] {
  const view = cartViewOf(state, gameData);
  const depot = homeDepot(state);
  const depotPlace = view.placeById.get(depot.id);
  if (depotPlace === undefined) {
    return [];
  }
  const reach = view.longReachFrom(depotPlace);
  const width = state.map.widthTiles;
  return state.map.tiles
    .map((tile, index) => ({ tile, coordinate: { column: index % width, row: Math.floor(index / width) } }))
    .filter(({ tile }) => tile.islandId === islandIdFor('home'))
    .filter(({ coordinate }) => {
      const refusal = findPlacementRefusal(state, gameData, kind, coordinate);
      return refusal === null || refusal.reason === 'cannotAfford';
    })
    .map(({ coordinate }) => ({ coordinate, seconds: secondsTo(reach, coordinate) }))
    .filter((entry): entry is { coordinate: TileCoordinate; seconds: number } => entry.seconds !== null)
    .sort((first, second) => second.seconds - first.seconds)
    .map((entry) => entry.coordinate);
}

describe('goods are never stranded', () => {
  for (const seed of seeds) {
    it(`every good the home island makes reaches the depot from its farthest site (seed ${seed})`, () => {
      const state = createNewGame(seed);
      state.progression.completedMilestoneIds = gameData.milestones.map((milestone) => milestone.id);
      const depot = homeDepot(state);
      depot.storage = {};
      for (const { kind, resource } of producedHere) {
        const [farthest] = reachableSitesFarthestFirst(state, kind);
        expect(farthest, `no site a cart can reach for a ${kind}`).toBeDefined();
        if (farthest !== undefined) {
          build(state, kind, farthest.column, farthest.row, { [resource]: gameData.buildings[kind].storageCapacityPerResource });
        }
      }
      const allArrived = () => producedHere.every(({ resource }) => (depot.storage[resource] ?? 0) > 0);
      runUntil(state, allArrived, [advanceCartSystem], ticksIn(longHaulAllowanceSeconds));
      expect(allArrived()).toBe(true);
    });
  }

  it('brings food by long haul to an empty cottage beyond walking reach of any food, so settlers can come', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5, { food: 100 });
    const cottage = build(state, 'cottage', 5 + 2 * cartRangeTiles, 5);
    runUntil(state, () => (cottage.storage.food ?? 0) > 0, [advanceCartSystem], ticksIn(longHaulAllowanceSeconds));
    expect(cottage.storage.food ?? 0).toBeGreaterThan(0);
  });

  it('brings stone home from a full quarry beyond the depot range, beside a station no train calls at, with none in store', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5, { wood: 110, food: 178 });
    const quarryColumn = 5 + 2 * cartRangeTiles;
    removeAllTrains(layFinishedLoop(state, loopAlong({ column: quarryColumn - 6, row: 7 }, { column: quarryColumn + 6, row: 7 }, 3)));
    addStation(state, { column: quarryColumn, row: 7 });
    const quarry = build(state, 'quarry', quarryColumn, 5, { stone: gameData.buildings.quarry.storageCapacityPerResource });
    runUntil(state, () => (depot.storage.stone ?? 0) > 0, [advanceCartSystem], ticksIn(longHaulAllowanceSeconds));
    expect(depot.storage.stone).toBeGreaterThan(0);
    expect(quarry.storage.stone ?? 0).toBeLessThan(gameData.buildings.quarry.storageCapacityPerResource);
  });
});
