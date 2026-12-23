// Ada's advice for chapter 3's last two goals: a brickworks first; then the
// cottages rebuilt one at a time, more bricks when they run out, a townhouse
// from the ground up if no cottage is left, and patience once enough are paid for.

import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId } from '../../src/game-data';
import type { Advice } from '../../src/interface/guidance/adviceTypes';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import type { Building, GameState } from '../../src/simulation';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { checkMilestones } from '../../src/simulation/progression/milestoneSystem';
import { Simulation } from '../../src/simulation/Simulation';
import { findFreeTileOfTerrain, homeDepot, homeIsland, testSeed } from '../helpers/testWorld';
import { startOfChapterThree } from './chapterThreeStart';

const townhousesAsked = 3;

function onGoal(goal: MilestoneId): GameState {
  const state = startOfChapterThree(testSeed);
  const index = gameData.milestones.findIndex((milestone) => milestone.id === goal);
  state.progression.completedMilestoneIds = gameData.milestones.slice(0, index).map((milestone) => milestone.id);
  homeDepot(state).storage = { wood: 60, stone: 60, food: 60, clay: 30, coal: 30 };
  // As the first tick of the goal does: works out how far along it is.
  checkMilestones(state, gameData);
  return state;
}

function cottagesOf(state: GameState): Building[] {
  return Object.values(state.buildings).filter((building) => building.kind === 'cottage');
}

function advise(state: GameState): Advice {
  return adviseOnCurrentGoal(state, gameData);
}

describe('advice for First bricks', () => {
  it('starts with a brickworks by the clay and coal', () => {
    expect(advise(onGoal('firstBricks'))).toMatchObject({ id: 'buildBrickworks', action: { kind: 'build', buildingKind: 'brickworks' } });
  });
});

describe('advice for A street of townhouses', () => {
  it('asks for bricks while there are too few to rebuild with', () => {
    expect(advise(onGoal('brickStreet')).id).toBe('buildBrickworks');
  });

  it('offers each cottage in turn, then a new townhouse, then waits for them to rise', () => {
    const state = onGoal('brickStreet');
    homeDepot(state).storage.bricks = 60;
    const simulation = new Simulation(state);
    for (const cottage of cottagesOf(state)) {
      const { id, action } = advise(simulation.state);
      expect({ id, action }).toEqual({ id: 'rebuildCottage', action: { kind: 'rebuild', buildingId: cottage.id, buildingKind: 'townhouse' } });
      expect(simulation.submit({ kind: 'rebuildBuilding', buildingId: cottage.id, buildingKind: 'townhouse' }).succeeded).toBe(true);
    }
    expect(advise(simulation.state)).toMatchObject({ id: 'buildTownhouse', action: { buildingKind: 'townhouse' } });
    for (let standing = cottagesOf(state).length; standing < townhousesAsked; standing += 1) {
      constructBuilding(simulation.state, gameData, 'townhouse', findFreeTileOfTerrain(simulation.state, homeIsland(simulation.state), 'grass'));
    }
    expect(advise(simulation.state)).toMatchObject({ id: 'waitForTownhouses', tone: 'waiting' });
  });

  it('does not ask for cottages again once they are townhouses', () => {
    const state = onGoal('brickStreet');
    homeDepot(state).storage.bricks = 60;
    for (const cottage of cottagesOf(state)) {
      state.buildings[cottage.id] = { ...cottage, kind: 'townhouse' };
    }
    expect(advise(state).id).toBe('buildTownhouse');
  });
});
