import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Building } from '../../src/simulation/GameState';
import { feedCottages } from '../../src/simulation/population/foodSystem';
import { build, createSmallWorld, residentsOf, runTicks, ticksIn } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';
import { addStation, layFinishedLoop, loopAlong } from '../helpers/railwayWorld';

/** How far a worker walks off-road on flat ground within the walking range. */
const walkingRangeTiles = Math.floor(gameData.roads.walkingRangeSeconds * gameData.roads.walkingPace.offRoadTilesPerSecond);
const pantryCapacity = gameData.buildings.cottage.storageCapacityPerResource;
const foodEatenPerMinute = gameData.buildings.cottage.housing?.foodEatenPerMinute ?? 0;

function housing(cottage: Building) {
  return requireValue(cottage.housing, 'housing');
}

describe('foodSystem', () => {
  it('cottages draw food from a depot within walking range', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5, { food: 20 });
    const cottage = build(state, 'cottage', 5 + walkingRangeTiles, 5);
    runTicks(state, 1, [feedCottages]);
    expect(depot.storage.food).toBe(20 - pantryCapacity);
    // One unit is eaten at once, so the residents are fed straight away.
    expect(cottage.storage.food).toBe(pantryCapacity - 1);
    expect(housing(cottage).residentsAreFed).toBe(true);
  });

  it("cottages draw food from a harbour or a station's platform within reach", () => {
    const state = createSmallWorld();
    const harbour = build(state, 'harbour', 5, 5, { food: 2 });
    layFinishedLoop(state, loopAlong({ column: 9, row: 1 }, { column: 9, row: 12 }, 3));
    const station = addStation(state, { column: 9, row: 5 });
    Object.assign(station.storage, { food: 20 });
    build(state, 'cottage', 7, 5);
    runTicks(state, 1, [feedCottages]);
    expect(harbour.storage.food ?? 0).toBe(0);
    expect(station.storage.food).toBe(20 - (pantryCapacity - 2));
  });

  it('cottages do not draw food from beyond walking range', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5, { food: 20 });
    const cottage = build(state, 'cottage', 5 + walkingRangeTiles + 1, 5);
    runTicks(state, 1, [feedCottages]);
    expect(depot.storage.food).toBe(20);
    expect(housing(cottage).residentsAreFed).toBe(false);
  });

  it('reach is measured on foot, so food is not fetched across water', () => {
    const waterWall = Array.from({ length: 19 }, (_, row) => `8,${row}`);
    const state = createSmallWorld({ oceanTiles: waterWall });
    const depot = build(state, 'depot', 6, 5, { food: 20 });
    build(state, 'cottage', 10, 5);
    runTicks(state, 1, [feedCottages]);
    expect(depot.storage.food).toBe(20);
  });

  it('a cottage eats foodEatenPerMinute from its pantry', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5, { food: pantryCapacity });
    runTicks(state, ticksIn(60), [feedCottages]);
    expect(cottage.storage.food).toBe(pantryCapacity - foodEatenPerMinute);
  });

  it('residents go hungry when the pantry runs out, and nobody starves or leaves', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5, { food: 1 });
    const residentCount = residentsOf(state, cottage).length;
    runTicks(state, 1, [feedCottages]);
    expect(housing(cottage).residentsAreFed).toBe(true);
    runTicks(state, ticksIn(60 / foodEatenPerMinute), [feedCottages]);
    expect(housing(cottage).residentsAreFed).toBe(false);
    runTicks(state, ticksIn(600), [feedCottages]);
    expect(residentsOf(state, cottage)).toHaveLength(residentCount);
    expect(Object.keys(state.workers)).toHaveLength(residentCount);
  });

  it('hungry residents are fed again once food arrives', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    runTicks(state, 10, [feedCottages]);
    expect(housing(cottage).residentsAreFed).toBe(false);
    build(state, 'depot', 7, 5, { food: 10 });
    runTicks(state, 1, [feedCottages]);
    expect(housing(cottage).residentsAreFed).toBe(true);
  });
});
