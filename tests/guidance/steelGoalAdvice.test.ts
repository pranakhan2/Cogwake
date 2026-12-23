// Ada's advice for First steel: a steelworks first; then, whichever of iron
// and coal runs low, the way to bring more of it; and nothing about either
// while there is enough.

import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import type { Building, GameState } from '../../src/simulation';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { Simulation } from '../../src/simulation/Simulation';
import { homeDepot, requireValue, testSeed } from '../helpers/testWorld';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterTwo } from './chapterTwoStart';
import { followTheGoalCard } from './guidedPlayer';

const goalsBefore: readonly MilestoneId[] = gameData.milestones.filter((milestone) => milestone.id !== 'firstSteel').map((milestone) => milestone.id);

const secondsToPourAcrossTheRiver = 30 * 60;

function readyForSteel(): GameState {
  const state = startOfChapterTwo(testSeed);
  state.progression.completedMilestoneIds = [...goalsBefore];
  homeDepot(state).storage = { wood: 80, stone: 80, food: 60, iron: 30, coal: 30 };
  return state;
}

/** Follows the card's first step, the steelworks, and plays on until it has hands. */
function withAStaffedSteelworks(state: GameState): Building {
  const { action } = adviseOnCurrentGoal(state, gameData);
  if (action?.kind !== 'build' || action.buildingKind !== 'steelworks') {
    throw new Error('expected to be told to build a steelworks');
  }
  const steelworks = constructBuilding(state, gameData, 'steelworks', requireValue(suggestedSites(state, gameData, action)[0], 'a site for the steelworks'));
  const simulation = new Simulation(state);
  for (let second = 0; second < 600 && steelworks.assignedWorkerIds.length === 0; second += 1) {
    simulation.advance(1);
  }
  expect(steelworks.assignedWorkerIds.length).toBeGreaterThan(0);
  return steelworks;
}

function demolish(state: GameState, building: Building): void {
  expect(new Simulation(state).submit({ kind: 'demolishBuilding', buildingId: building.id }).succeeded).toBe(true);
}

/** Sets the iron and coal in every building, with none on the road between them. */
function leaveInEveryStore(state: GameState, stock: { iron: number; coal: number }): void {
  for (const building of Object.values(state.buildings)) {
    building.storage = { ...building.storage, ...stock };
  }
  for (const cart of Object.values(state.carts.carts)) {
    cart.load = null;
  }
}

describe('advice for First steel', () => {
  it('starts with a steelworks', () => {
    expect(adviseOnCurrentGoal(readyForSteel(), gameData).id).toBe('buildSteelworks');
  });

  it('asks for a second lumber camp when wood is short and one camp feeds the island', () => {
    const state = readyForSteel();
    const [kept, ...others] = Object.values(state.buildings).filter((building) => building.kind === 'lumberCamp');
    expect(kept).toBeDefined();
    others.forEach((camp) => demolish(state, camp));
    for (const building of Object.values(state.buildings)) {
      building.storage = { ...building.storage, wood: 0 };
    }
    homeDepot(state).storage.wood = 10;
    expect(adviseOnCurrentGoal(state, gameData)).toMatchObject({ id: 'buildAnotherLumberCamp', action: { buildingKind: 'lumberCamp' } });
  });

  it('with iron running out and no iron island settled, points over the sea for more', () => {
    const state = readyForSteel();
    withAStaffedSteelworks(state);
    leaveInEveryStore(state, { iron: 0, coal: 10 });
    expect(adviseOnCurrentGoal(state, gameData).id).toBe('buildHarbourOverseas');
  });

  it('with the iron across a river and nothing to carry it, says so, and the road it offers brings the iron over', () => {
    const seedWithARiverBetween = 6;
    const state = startOfChapterTwo(seedWithARiverBetween, 'depot');
    state.progression.completedMilestoneIds = [...goalsBefore];
    const harbour = requireValue(Object.values(state.buildings).find((building) => building.kind === 'harbour'), 'the harbour');
    harbour.storage = { wood: 80, stone: 80, food: 60, coal: 60 };
    const game = new PlaythroughGame(seedWithARiverBetween, state);
    const record = followTheGoalCard(game, secondsToPourAcrossTheRiver, 'firstSteel');
    const story = record.log.join('\n');
    expect(story).toMatch(/ironCutOff: staked out \d+ tiles of road/);
    expect(record.completedAtSeconds.get('firstSteel'), story).toBeDefined();
  });

  it('with coal running out, brings the coal route back', () => {
    const state = readyForSteel();
    withAStaffedSteelworks(state);
    leaveInEveryStore(state, { iron: 10, coal: 0 });
    const advice = adviseOnCurrentGoal(state, gameData);
    expect(advice).toMatchObject({ id: 'buildHarbourOverseas', action: { islandId: 'island-coal' } });
  });
});
