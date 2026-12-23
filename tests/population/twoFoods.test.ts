// Two foods (GAME_DESIGN section 7): people eat whatever there is, farm food
// or fish; a table with both brings settlers a little sooner, and nothing else.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { feedCottages } from '../../src/simulation/population/foodSystem';
import { bedsForFarmhandsOn } from '../../src/simulation/population/farmhandsWithRations';
import { secondsBetweenSettlersOn, whatHoldsSettlersBack } from '../../src/simulation/population/settlementSystem';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { build, createSmallWorld, homeIslandId, runTicks, ticksIn } from '../helpers/smallWorld';

const pantryCapacity = gameData.buildings.cottage.storageCapacityPerResource;
const eatenPerMinute = gameData.buildings.cottage.housing?.foodEatenPerMinute ?? 0;

describe('two foods', () => {
  it('fish alone feeds a cottage as well as farm food does', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5, { fish: 40 });
    const cottage = build(state, 'cottage', 7, 5);
    runTicks(state, ticksIn(120), [feedCottages]);
    expect(cottage.housing?.residentsAreFed).toBe(true);
    const eaten = 40 - (depot.storage.fish ?? 0) - (cottage.storage.fish ?? 0);
    expect(eaten).toBe(2 * eatenPerMinute);
  });

  it('a pantry stocks both, and eating them in turn keeps both on the table', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 7, 5, { food: pantryCapacity, fish: pantryCapacity });
    runTicks(state, ticksIn(60), [feedCottages]);
    expect((cottage.storage.food ?? 0) + (cottage.storage.fish ?? 0)).toBe(2 * pantryCapacity - eatenPerMinute);
    expect(Math.abs((cottage.storage.food ?? 0) - (cottage.storage.fish ?? 0))).toBeLessThanOrEqual(1);
  });

  it('settlers come sooner by hurryFromVariedFood when every table has both foods', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5, { food: 40 });
    build(state, 'cottage', 7, 5);
    runTicks(state, 1, [feedCottages]);
    expect(secondsBetweenSettlersOn(state, gameData, homeIslandId)).toBe(gameData.settlement.secondsBetweenSettlersWhenWellFed);
    depot.storage.fish = 40;
    runTicks(state, 1, [feedCottages]);
    const hurried = gameData.settlement.secondsBetweenSettlersWhenWellFed * (1 - gameData.settlement.hurryFromVariedFood);
    expect(secondsBetweenSettlersOn(state, gameData, homeIslandId)).toBeCloseTo(hurried);
  });

  it('eats grain and fish in turn even while the depot keeps the pantry full of both', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5, { food: 100, fish: 100 });
    build(state, 'cottage', 7, 5);
    runTicks(state, ticksIn(4 * 60), [feedCottages]);
    const { food = 0, fish = 0 } = state.statistics.foodEatenInCottages;
    expect(fish).toBeGreaterThan(0);
    expect(Math.abs(food - fish)).toBeLessThanOrEqual(1);
  });

  it('settlers come to a bed with only fish in reach', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { fish: 20 });
    constructBuilding(state, gameData, 'cottage', { column: 4, row: 4 });
    build(state, 'lumberCamp', 6, 4);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBeNull();
  });

  it('a fishery nobody works lets its first hands bring their own rations, as a farm does', () => {
    const state = createSmallWorld({ oceanTiles: Array.from({ length: 20 }, (_, row) => `8,${row}`) });
    build(state, 'depot', 2, 2);
    constructBuilding(state, gameData, 'cottage', { column: 4, row: 4 });
    expect(bedsForFarmhandsOn(state, gameData, homeIslandId)).toBeNull();
    build(state, 'fishery', 7, 4);
    expect(bedsForFarmhandsOn(state, gameData, homeIslandId)).not.toBeNull();
  });
});
