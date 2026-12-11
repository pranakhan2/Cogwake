import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId } from '../../src/game-data';
import type { Building, GameState } from '../../src/simulation/GameState';
import { checkMilestones } from '../../src/simulation/progression/milestoneSystem';
import { isBuildingUnlocked } from '../../src/simulation/progression/unlocks';
import { build, createSmallWorld } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

/** A world with an iron island east of column 20, and the chain completed up to `milestoneId`. */
function worldAtMilestone(milestoneId: MilestoneId): GameState {
  const state = createSmallWorld({ oceanColumn: 20 });
  const index = gameData.milestones.findIndex((milestone) => milestone.id === milestoneId);
  state.progression.completedMilestoneIds = gameData.milestones.slice(0, index).map((milestone) => milestone.id);
  return state;
}

function check(state: GameState): void {
  checkMilestones(state, gameData);
}

function isCompleted(state: GameState, milestoneId: MilestoneId): boolean {
  return state.progression.completedMilestoneIds.includes(milestoneId);
}

function feedEveryone(cottages: readonly Building[]): void {
  for (const cottage of cottages) {
    requireValue(cottage.housing, 'housing').residentsAreFed = true;
  }
}

function linkBySea(state: GameState, from: Building, to: Building): void {
  state.seaRoutes['seaRoute-1'] = {
    id: 'seaRoute-1',
    originHarbourId: from.id,
    destinationHarbourId: to.id,
    waterPath: [],
    manifests: { outbound: [], return: [] },
    ship: {
      distanceAlongPathTiles: 0,
      travelDirection: 'outbound',
      dockedAt: null,
      cargo: {},
      position: from.tile,
      previousPosition: from.tile,
    },
  };
}

describe('milestoneSystem', () => {
  it('First timber counts wood delivered to storehouses, not the starting stock', () => {
    const state = worldAtMilestone('firstTimber');
    build(state, 'depot', 5, 5, { wood: 60 });
    check(state);
    expect(isCompleted(state, 'firstTimber')).toBe(false);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 0, required: 20 });
    state.statistics.resourcesDeliveredToStorehouses = { wood: 20 };
    check(state);
    expect(isCompleted(state, 'firstTimber')).toBe(true);
  });

  it('completing a milestone unlocks its buildings', () => {
    const state = worldAtMilestone('firstTimber');
    expect(isBuildingUnlocked(state, gameData, 'quarry')).toBe(false);
    state.statistics.resourcesDeliveredToStorehouses = { wood: 20 };
    check(state);
    expect(isBuildingUnlocked(state, gameData, 'quarry')).toBe(true);
  });

  it('A roof and a meal: house 12 workers in cottages whose residents are fed', () => {
    const state = worldAtMilestone('aRoofAndAMeal');
    const cottages = [build(state, 'cottage', 5, 5), build(state, 'cottage', 6, 5), build(state, 'cottage', 7, 5)];
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 0, required: 12 });
    feedEveryone(cottages.slice(0, 1));
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 4, required: 12 });
    feedEveryone(cottages);
    check(state);
    expect(isCompleted(state, 'aRoofAndAMeal')).toBe(true);
  });

  it('Iron horse: a train line delivers cargo', () => {
    const state = worldAtMilestone('ironHorse');
    check(state);
    expect(isCompleted(state, 'ironHorse')).toBe(false);
    state.statistics.cargoUnitsDeliveredByTrain = 1;
    check(state);
    expect(isCompleted(state, 'ironHorse')).toBe(true);
  });

  it('Set sail: a sea route links the home island with the iron island', () => {
    const state = worldAtMilestone('setSail');
    const homeHarbour = build(state, 'harbour', 19, 5);
    const ironHarbour = build(state, 'harbour', 21, 5);
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 0, required: 1 });
    linkBySea(state, ironHarbour, homeHarbour);
    check(state);
    expect(isCompleted(state, 'setSail')).toBe(true);
  });

  it('Foothold: an iron mine on the iron island completes a production cycle', () => {
    const state = worldAtMilestone('foothold');
    const homeMine = build(state, 'ironMine', 5, 5);
    const ironMine = build(state, 'ironMine', 25, 5);
    requireValue(homeMine.production, 'production').completedCycles = 3;
    check(state);
    expect(isCompleted(state, 'foothold')).toBe(false);
    requireValue(ironMine.production, 'production').completedCycles = 1;
    check(state);
    expect(isCompleted(state, 'foothold')).toBe(true);
  });

  it('First pour: 20 iron stored on one island, not spread over two', () => {
    const state = worldAtMilestone('firstPour');
    const homeDepot = build(state, 'depot', 5, 5, { iron: 15 });
    build(state, 'harbour', 25, 5, { iron: 15 });
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 15, required: 20 });
    homeDepot.storage = { iron: 20 };
    check(state);
    expect(isCompleted(state, 'firstPour')).toBe(true);
  });

  it('one milestone completes per tick at most, and progress moves on to the next at once', () => {
    const state = worldAtMilestone('firstTimber');
    state.statistics.resourcesDeliveredToStorehouses = { wood: 50 };
    state.statistics.cargoUnitsDeliveredByTrain = 5;
    const cottages = [build(state, 'cottage', 5, 5), build(state, 'cottage', 6, 5), build(state, 'cottage', 7, 5)];
    feedEveryone(cottages);
    check(state);
    expect(state.progression.completedMilestoneIds).toEqual(['firstTimber']);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 12, required: 12 });
    check(state);
    check(state);
    expect(state.progression.completedMilestoneIds).toEqual(['firstTimber', 'aRoofAndAMeal', 'ironHorse']);
  });

  it('shows progress capped at the amount required', () => {
    const state = worldAtMilestone('firstTimber');
    state.statistics.resourcesDeliveredToStorehouses = { wood: 20 };
    feedEveryone([
      build(state, 'cottage', 5, 5),
      build(state, 'cottage', 6, 5),
      build(state, 'cottage', 7, 5),
      build(state, 'cottage', 8, 5),
    ]);
    check(state);
    // Sixteen fed workers, while "A roof and a meal" asks for twelve.
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 12, required: 12 });
  });

  it('shows no progress once the whole chain is complete', () => {
    const state = worldAtMilestone('firstPour');
    build(state, 'depot', 5, 5, { iron: 25 });
    check(state);
    expect(isCompleted(state, 'firstPour')).toBe(true);
    expect(state.progression.currentMilestoneProgress).toBeNull();
    check(state);
    expect(state.progression.currentMilestoneProgress).toBeNull();
  });
});
