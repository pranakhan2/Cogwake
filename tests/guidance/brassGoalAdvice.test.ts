// Ada's advice for chapter 4's last goals: a brassworks once the copper is
// home, copper again when it runs out, more bricks or brass while the clock
// tower wants them, then a site in town, then patience while it rises.

import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId, type ResourceAmounts } from '../../src/game-data';
import type { Advice } from '../../src/interface/guidance/adviceTypes';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import type { GameState } from '../../src/simulation';
import { homesHearing } from '../../src/simulation';
import { checkMilestones } from '../../src/simulation/progression/milestoneSystem';
import { Simulation } from '../../src/simulation/Simulation';
import { homeDepot, requireValue, testSeed } from '../helpers/testWorld';
import { startOfChapterFour } from './chapterFourStart';

function onGoal(goal: MilestoneId, stores: ResourceAmounts): GameState {
  const state = startOfChapterFour(testSeed);
  const index = gameData.milestones.findIndex((milestone) => milestone.id === goal);
  state.progression.completedMilestoneIds = gameData.milestones.slice(0, index).map((milestone) => milestone.id);
  homeDepot(state).storage = { wood: 60, stone: 60, food: 60, ...stores };
  // As the first tick of the goal does: works out how far along it is.
  checkMilestones(state, gameData);
  return state;
}

function advise(state: GameState): Advice {
  return adviseOnCurrentGoal(state, gameData);
}

describe('advice for First brass', () => {
  it('starts with a brassworks by the copper and coal', () => {
    expect(advise(onGoal('firstBrass', { copper: 30, coal: 30 }))).toMatchObject({ id: 'buildBrassworks', action: { kind: 'build', buildingKind: 'brassworks' } });
  });
});

describe('advice for The town clock', () => {
  it('asks for whatever the tower still lacks', () => {
    expect(advise(onGoal('townClock', { brass: 60, clay: 30, coal: 30 })).id).toBe('buildBrickworks');
    expect(advise(onGoal('townClock', { bricks: 60, copper: 30, coal: 30 })).id).toBe('buildBrassworks');
  });

  it('puts the tower where homes will hear it, then waits for it to rise', () => {
    const state = onGoal('townClock', { bricks: 60, brass: 60 });
    const { id, action } = advise(state);
    expect(id).toBe('buildClockTower');
    if (action?.kind !== 'build') {
      throw new Error('expected a building to be suggested');
    }
    const site = requireValue(suggestedSites(state, gameData, action)[0], 'a site');
    const simulation = new Simulation(state);
    const result = simulation.submit({ kind: 'placeBuilding', buildingKind: 'clockTower', tile: site });
    const tower = requireValue(result.succeeded && result.createdId !== null ? simulation.state.buildings[result.createdId] : undefined, 'the tower');
    expect(advise(simulation.state).id).not.toBe('buildClockTower');
    tower.construction = null;
    expect(homesHearing(simulation.state, gameData, tower).length).toBeGreaterThan(0);
  });
});
