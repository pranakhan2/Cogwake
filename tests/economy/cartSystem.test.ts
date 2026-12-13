// The cart system in the running game (GAME_DESIGN.md section 8, "Roads,
// carts and walking"): storehouses' carts fetch producers' output within the
// carts' range, roads stretch that range, goods a road brings within reach
// count as brought in by road, platform goods are cleared to a storehouse,
// and carts never cross the sea.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { advanceCartSystem } from '../../src/simulation/economy/cartSystem';
import type { GameState, TileCoordinate } from '../../src/simulation/GameState';
import { layRoad } from '../../src/simulation/roads/layRoad';
import { roadGroundOf } from '../../src/simulation/works/worksGround';
import { addStation, layFinishedLoop, loopAlong, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, runTicks, ticksIn } from '../helpers/smallWorld';

/** Carts set out for a full load, so the tests leave whole loads. */
const twoLoads = 2 * gameData.roads.carts.loadUnits;
/** How far a cart goes off-road on flat ground within the cart range. */
const cartRangeTiles = Math.floor(gameData.roads.carts.rangeSeconds * gameData.roads.carts.pace.offRoadTilesPerSecond);

function runCarts(state: GameState, seconds: number): void {
  runTicks(state, ticksIn(seconds), [advanceCartSystem]);
}

function layFinishedRoad(state: GameState, from: TileCoordinate, to: TileCoordinate): void {
  const result = layRoad(roadGroundOf(state), state.roads, straightRun(from, to), gameData.roads);
  expect(result.laid).toBe(true);
}

describe('cart system', () => {
  it("a depot's carts fetch a producer's output within cart range, and it counts as delivered", () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    const lumberCamp = build(state, 'lumberCamp', 5 + cartRangeTiles - 1, 5, { wood: twoLoads });
    runCarts(state, 60);
    expect(depot.storage.wood).toBe(twoLoads);
    expect(lumberCamp.storage.wood ?? 0).toBe(0);
    expect(state.statistics.resourcesDeliveredToStorehouses.wood).toBe(twoLoads);
    expect(state.statistics.goodsBroughtInByRoad).toBe(0);
  });

  it('output beyond cart range still comes in, by a slow long haul', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    const lumberCamp = build(state, 'lumberCamp', 5 + 2 * cartRangeTiles, 5, { wood: twoLoads });
    runCarts(state, 600);
    expect(depot.storage.wood).toBe(twoLoads);
    expect(lumberCamp.storage.wood ?? 0).toBe(0);
  });

  it('a road brings a far producer within reach, and what comes in counts as brought in by road', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    const farColumn = 5 + 2 * cartRangeTiles;
    build(state, 'lumberCamp', farColumn, 5, { wood: twoLoads });
    layFinishedRoad(state, { column: 6, row: 5 }, { column: farColumn - 1, row: 5 });
    runCarts(state, 120);
    expect(depot.storage.wood).toBe(twoLoads);
    expect(state.statistics.goodsBroughtInByRoad).toBe(twoLoads);
  });

  it("carts clear goods left on a station's platform into a storehouse", () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    layFinishedLoop(state, loopAlong({ column: 8, row: 1 }, { column: 8, row: 12 }, 3));
    const station = addStation(state, { column: 8, row: 5 });
    Object.assign(station.storage, { stone: twoLoads });
    runCarts(state, 120);
    expect(depot.storage.stone).toBe(twoLoads);
    expect(station.storage.stone ?? 0).toBe(0);
  });

  it('carts do not cross the sea to another island', () => {
    const state = createSmallWorld({ oceanColumn: 7 });
    const depot = build(state, 'depot', 6, 5);
    const ironMine = build(state, 'ironMine', 8, 5, { ironOre: 2 });
    runCarts(state, 60);
    expect(depot.storage.ironOre ?? 0).toBe(0);
    expect(ironMine.storage).toEqual({ ironOre: 2 });
  });

  it('a cart whose depot is demolished puts its load into the island storage', () => {
    const state = createSmallWorld();
    const keptDepot = build(state, 'depot', 25, 5);
    const depot = build(state, 'depot', 5, 5);
    build(state, 'lumberCamp', 8, 5, { wood: twoLoads });
    runTicks(state, 1, [advanceCartSystem]);
    const loaded = () => Object.values(state.carts.carts).some((cart) => cart.load !== null);
    for (let tick = 0; tick < ticksIn(60) && !loaded(); tick += 1) {
      runTicks(state, 1, [advanceCartSystem]);
    }
    expect(loaded()).toBe(true);
    delete state.buildings[depot.id];
    const tile = state.map.tiles[depot.tile.row * state.map.widthTiles + depot.tile.column];
    if (tile !== undefined) {
      tile.buildingId = null;
    }
    runTicks(state, 1, [advanceCartSystem]);
    expect((keptDepot.storage.wood ?? 0) + (state.buildings[depot.id]?.storage.wood ?? 0)).toBeGreaterThan(0);
  });
});
