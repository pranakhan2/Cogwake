// A producer whose store holds less than two cycles' output (a farm: six
// food a cycle, room for ten) works on while a cart is on its way to fetch,
// instead of standing idle for every round trip; if the cart is late, the
// finished cycle waits for room, so no goods are lost.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { advanceProduction } from '../../src/simulation/economy/productionSystem';
import type { Building, GameState } from '../../src/simulation/GameState';
import { build, createSmallWorld, putAtWork, residentsOf, runTicks, ticksIn } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

const farmCycleSeconds = gameData.buildings.farm.production?.cycleSeconds ?? 0;

function workedFarm(): { state: GameState; farm: Building } {
  const state = createSmallWorld();
  const cottage = build(state, 'cottage', 3, 5);
  const farm = build(state, 'farm', 6, 5);
  requireValue(cottage.housing, 'housing').residentsAreFed = true;
  residentsOf(state, cottage)
    .slice(0, gameData.buildings.farm.workerPosts)
    .forEach((worker) => putAtWork(worker, farm));
  farm.storage = { food: 6 };
  return { state, farm };
}

function cartComingFor(state: GameState, farm: Building, amount: number): void {
  state.carts.carts['test-cart'] = {
    id: 'test-cart',
    homePlaceId: 'test-hub',
    islandId: farm.islandId,
    tile: farm.tile,
    job: { kind: 'fetch', servedPlaceId: farm.id, pickupPlaceId: farm.id, dropoffPlaceId: 'test-hub', resource: 'food', amount },
    load: null,
    leg: null,
  };
}

describe('producing while a cart comes', () => {
  it('waits with no cart coming, as the next harvest would not fit', () => {
    const { state, farm } = workedFarm();
    runTicks(state, ticksIn(farmCycleSeconds / 2), [advanceProduction]);
    expect(farm.production?.stall).toBe('outputStorageFull');
    expect(farm.production?.progressSeconds).toBe(0);
  });

  it('works on while a cart is coming for the food, and holds the harvest until it has room', () => {
    const { state, farm } = workedFarm();
    cartComingFor(state, farm, 5);
    runTicks(state, ticksIn(farmCycleSeconds * 2), [advanceProduction]);
    expect(farm.production?.progressSeconds).toBeCloseTo(farmCycleSeconds);
    expect(farm.production?.stall).toBe('outputStorageFull');
    expect(farm.storage.food).toBe(6);
    farm.storage = { food: 1 };
    delete state.carts.carts['test-cart'];
    runTicks(state, 1, [advanceProduction]);
    expect(farm.storage.food).toBe(7);
    expect(farm.production?.completedCycles).toBe(1);
  });
});
