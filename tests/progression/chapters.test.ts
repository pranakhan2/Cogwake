// The story in chapters: goals are numbered within their chapter, a world
// from before the coal island plays on without the coal goals, and chapter
// 2's goals count fish eaten, a harbour on the coal island, and coal and then
// steel at home.

import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId } from '../../src/game-data';
import { canEverBeUnlocked, chainOf, chapterStandingOf, createNewGame, currentMilestone, isBuildingUnlocked, islandIdFor, type GameState } from '../../src/simulation';
import { checkMilestones } from '../../src/simulation/progression/milestoneSystem';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { twoIslandData } from '../helpers/twoIslandWorld';
import { findFreeTileOfTerrain, homeDepot, requireValue, testSeed } from '../helpers/testWorld';

/** A three-island world whose chain is complete up to `milestoneId`. */
function worldAt(milestoneId: MilestoneId): GameState {
  const state = createNewGame(testSeed);
  const index = gameData.milestones.findIndex((milestone) => milestone.id === milestoneId);
  state.progression.completedMilestoneIds = gameData.milestones.slice(0, index).map((milestone) => milestone.id);
  return state;
}

function isReached(state: GameState, milestoneId: MilestoneId): boolean {
  checkMilestones(state, gameData);
  return state.progression.completedMilestoneIds.includes(milestoneId);
}

function amountAsked(milestoneId: MilestoneId): number {
  const condition = gameData.milestones.find((milestone) => milestone.id === milestoneId)?.condition;
  return condition !== undefined && 'amount' in condition ? condition.amount : 0;
}

describe('chapters', () => {
  it('numbers goals within their chapter', () => {
    const state = createNewGame(testSeed);
    expect(chapterStandingOf(state, gameData, 'firstPour')).toEqual({ chapter: 1, goalNumber: 8, goalsInChapter: 8 });
    expect(chapterStandingOf(state, gameData, 'blackIsle')).toEqual({ chapter: 2, goalNumber: 2, goalsInChapter: 4 });
  });

  it('a world without the coal island ends its story at the net, with no goal or building it could never reach', () => {
    const state = createNewGame(testSeed, twoIslandData);
    const chain = chainOf(state, gameData).map((milestone) => milestone.id);
    expect(chain).not.toContain('blackIsle');
    expect(chain).not.toContain('coalHome');
    expect(chapterStandingOf(state, gameData, 'castANet')).toEqual({ chapter: 2, goalNumber: 1, goalsInChapter: 1 });
    expect(chapterStandingOf(state, gameData, 'coalHome')).toBeNull();
    expect(canEverBeUnlocked(state, gameData, 'coalMine')).toBe(false);
    expect(canEverBeUnlocked(state, gameData, 'steelworks')).toBe(false);
    expect(canEverBeUnlocked(state, gameData, 'fishery')).toBe(true);
    state.progression.completedMilestoneIds = chain;
    expect(currentMilestone(state, gameData)).toBeNull();
  });
});

describe('chapter 2', () => {
  it('Cast a net counts fish eaten, not grain', () => {
    const state = worldAt('castANet');
    state.statistics.foodEatenInCottages = { food: 100 };
    expect(isReached(state, 'castANet')).toBe(false);
    state.statistics.foodEatenInCottages = { food: 100, fish: amountAsked('castANet') };
    expect(isReached(state, 'castANet')).toBe(true);
  });

  it('The black isle asks for a finished harbour on the coal island and opens the coal mine', () => {
    const state = worldAt('blackIsle');
    expect(isReached(state, 'blackIsle')).toBe(false);
    const coalIsland = requireValue(state.islands[islandIdFor('coal')], 'coal island');
    constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, coalIsland, 'shore'));
    expect(isReached(state, 'blackIsle')).toBe(true);
    expect(gameData.milestones.find((milestone) => milestone.id === 'blackIsle')?.unlocksBuildings).toContain('coalMine');
  });

  it('Coal comes home counts coal in the home stores only', () => {
    const state = worldAt('coalHome');
    const coalIsland = requireValue(state.islands[islandIdFor('coal')], 'coal island');
    const harbour = constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, coalIsland, 'shore'));
    harbour.storage = { coal: amountAsked('coalHome') };
    expect(isReached(state, 'coalHome')).toBe(false);
    homeDepot(state).storage = { coal: amountAsked('coalHome') };
    expect(isReached(state, 'coalHome')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'steelworks')).toBe(true);
  });

  it('First steel closes the chapter with steel in the home stores, and carries on a save whose story ended with coal', () => {
    const state = worldAt('firstSteel');
    expect(currentMilestone(state, gameData)?.id).toBe('firstSteel');
    expect(chapterStandingOf(state, gameData, 'firstSteel')).toEqual({ chapter: 2, goalNumber: 4, goalsInChapter: 4 });
    homeDepot(state).storage = { iron: 60, coal: 60 };
    expect(isReached(state, 'firstSteel')).toBe(false);
    homeDepot(state).storage = { steel: amountAsked('firstSteel') };
    expect(isReached(state, 'firstSteel')).toBe(true);
    expect(currentMilestone(state, gameData)).toBeNull();
  });
});
