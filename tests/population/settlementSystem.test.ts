// The settlement rules (GAME_DESIGN section 13): finished cottages start
// empty and settlers come one at a time while the island has a spare bed,
// food within reach of it and work waiting for hands; they come quicker
// when the people already there are fed, land at the harbour (or a
// storehouse) and walk home. No island is left unable to grow.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Building, GameState } from '../../src/simulation/GameState';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { advanceCommuting } from '../../src/simulation/population/commutingSystem';
import {
  secondsBetweenSettlersOn,
  welcomeSettlers,
  whatHoldsSettlersBack,
} from '../../src/simulation/population/settlementSystem';
import { Simulation } from '../../src/simulation/Simulation';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { build, createSmallWorld, employ, homeIslandId, ironIslandId, residentsOf, runTicks, runUntil, ticksIn } from '../helpers/smallWorld';
import { findFreeTile, homeDepot, homeIsland, requireValue, terrainAt, testSeed } from '../helpers/testWorld';

/** A finished cottage with nobody in it yet. */
function emptyCottage(state: GameState, column: number, row: number): Building {
  return constructBuilding(state, gameData, 'cottage', { column, row });
}

const slowest = gameData.settlement.secondsBetweenSettlers;
const quickest = gameData.settlement.secondsBetweenSettlersWhenWellFed;

describe('settlers', () => {
  it('settlers arrive one at a time while there is a spare bed, food in reach and work waiting', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { food: 20 });
    const cottage = emptyCottage(state, 4, 4);
    build(state, 'lumberCamp', 6, 4);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBeNull();
    runTicks(state, ticksIn(slowest) - 1, [welcomeSettlers]);
    expect(cottage.housing?.residentWorkerIds).toHaveLength(0);
    runTicks(state, 1, [welcomeSettlers]);
    expect(cottage.housing?.residentWorkerIds).toHaveLength(1);
  });

  it('no settlers come without a spare bed', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { food: 20 });
    build(state, 'lumberCamp', 6, 4);
    build(state, 'lumberCamp', 6, 6);
    build(state, 'lumberCamp', 6, 8);
    build(state, 'cottage', 4, 4);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBe('noSpareBeds');
  });

  it('no settlers come without work waiting for them', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { food: 20 });
    emptyCottage(state, 4, 4);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBe('noWorkWaiting');
  });

  it('no settlers come without food within reach of a spare bed', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2);
    build(state, 'cottage', 4, 2);
    emptyCottage(state, 4, 4);
    build(state, 'quarry', 6, 4);
    build(state, 'quarry', 6, 6);
    build(state, 'quarry', 6, 8);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBe('noFoodInReach');
    runTicks(state, ticksIn(slowest * 3), [welcomeSettlers]);
    expect(Object.keys(state.workers)).toHaveLength(4);
  });

  it('settlers come quicker when the residents are well fed', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 4, 4);
    expect(secondsBetweenSettlersOn(state, gameData, homeIslandId)).toBe(slowest);
    if (cottage.housing !== null) {
      cottage.housing.residentsAreFed = true;
    }
    expect(secondsBetweenSettlersOn(state, gameData, homeIslandId)).toBe(quickest);
  });

  it('a settler lands at the harbour if the island has one, walks home and is ready to work on arrival', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    build(state, 'depot', 2, 2, { food: 20 });
    const harbour = build(state, 'harbour', 19, 4, { food: 10 });
    const cottage = emptyCottage(state, 14, 4);
    build(state, 'lumberCamp', 12, 4);
    runTicks(state, ticksIn(slowest), [welcomeSettlers]);
    const settler = requireValue(residentsOf(state, cottage)[0], 'settler');
    expect(settler.position).toEqual(harbour.tile);
    expect(settler.isSettlingIn).toBe(true);
    runUntil(state, () => settler.activity.kind === 'atHome', [advanceCommuting]);
    expect(settler.position).toEqual(cottage.tile);
    expect(settler.isSettlingIn).toBeUndefined();
    expect(settler.activity).toEqual({ kind: 'atHome', restSecondsRemaining: 0 });
  });

  it('a settler with a river between the harbour and the cottage is set down at the door, not left on the quay', () => {
    const riverColumn = 16;
    const state = createSmallWorld({ oceanColumn: 20, oceanTiles: Array.from({ length: 20 }, (_, row) => `${riverColumn},${row}`) });
    build(state, 'depot', 2, 2, { food: 20 });
    build(state, 'harbour', 19, 4);
    const cottage = emptyCottage(state, 5, 4);
    build(state, 'lumberCamp', 7, 4);
    runTicks(state, ticksIn(slowest), [welcomeSettlers]);
    const settler = requireValue(residentsOf(state, cottage)[0], 'settler');
    expect(settler.position).toEqual(cottage.tile);
    expect(settler.isSettlingIn).toBeUndefined();
  });

  it('the first farmhands come to an island where nobody lives even with no food, so a starving island can recover', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2);
    const cottage = emptyCottage(state, 4, 4);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBe('noWorkWaiting');
    build(state, 'farm', 6, 4);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBeNull();
    runTicks(state, ticksIn(slowest), [welcomeSettlers]);
    expect(cottage.housing?.residentWorkerIds).toHaveLength(1);
  });

  it('while nobody works a farm, settlers come to a bed a walk from it even with no food, but not once a farmhand is at work', () => {
    const state = createSmallWorld({ oceanColumn: 24 });
    build(state, 'depot', 2, 2);
    build(state, 'cottage', 4, 2);
    build(state, 'quarry', 6, 4);
    build(state, 'quarry', 6, 6);
    const farm = build(state, 'farm', 16, 4);
    const besideFarm = emptyCottage(state, 16, 6);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBeNull();
    runTicks(state, ticksIn(slowest), [welcomeSettlers]);
    const farmhand = requireValue(residentsOf(state, besideFarm)[0], 'farmhand');
    employ(farmhand, farm);
    expect(whatHoldsSettlersBack(state, gameData, homeIslandId)).toBe('noFoodInReach');
  });

  it('settlers wait for food on an iron island with no farmland, until the ship brings some', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    const harbour = build(state, 'harbour', 21, 4);
    emptyCottage(state, 23, 4);
    build(state, 'ironMine', 25, 4);
    expect(whatHoldsSettlersBack(state, gameData, ironIslandId)).toBe('noFoodInReach');
    harbour.storage = { food: 10 };
    expect(whatHoldsSettlersBack(state, gameData, ironIslandId)).toBeNull();
  });

  it('in a new game, a first cottage and lumber camp have people living there within a minute', () => {
    const state = createNewGame(testSeed);
    const simulation = new Simulation(state);
    const depot = homeDepot(state);
    const near = (tile: { column: number; row: number }) =>
      Math.max(Math.abs(tile.column - depot.tile.column), Math.abs(tile.row - depot.tile.row)) <= 4;
    const forestEdge = findFreeTile(state, homeIsland(state), (tile) => near(tile) && terrainAt(state, tile) === 'forest');
    expect(simulation.submit({ kind: 'placeBuilding', buildingKind: 'lumberCamp', tile: forestEdge }).succeeded).toBe(true);
    const grass = findFreeTile(state, homeIsland(state), (tile) => near(tile) && terrainAt(state, tile) === 'grass');
    expect(simulation.submit({ kind: 'placeBuilding', buildingKind: 'cottage', tile: grass }).succeeded).toBe(true);
    for (let second = 0; second < 60; second += 1) {
      simulation.advance(1);
    }
    expect(Object.keys(state.workers).length).toBeGreaterThan(0);
  });
});
