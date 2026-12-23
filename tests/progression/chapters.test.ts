// The story in chapters: goals are numbered within their chapter, a world
// from before a newer island plays on without their
// goals, chapter 2's goals count fish eaten, a harbour on the coal island,
// and coal and then steel at home, and chapter 3's a harbour on the shoals,
// clay and then bricks at home, and a street of townhouses there, and
// chapter 4's a harbour on the copper island, copper and then brass at
// home, and a clock tower there, and chapter 5's an airship dock at home, a
// flight to the sky island and its crystal at home.

import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId } from '../../src/game-data';
import { canEverBeUnlocked, chainOf, chapterStandingOf, createNewGame, currentMilestone, isBuildingUnlocked, islandIdFor, type GameState, type Island } from '../../src/simulation';
import { checkMilestones } from '../../src/simulation/progression/milestoneSystem';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { chapterEndingFor } from '../../src/interface/text';
import { fiveIslandData, fourIslandData, threeIslandData, twoIslandData } from '../helpers/twoIslandWorld';
import { findFreeTileOfTerrain, homeDepot, homeIsland, ironIsland, requireValue, testSeed } from '../helpers/testWorld';

/** A new world whose chain is complete up to `milestoneId`. */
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

  it('a world without the clay shoals ends its story at the first steel, and says kindly that a new game has more', () => {
    const state = createNewGame(testSeed, threeIslandData);
    const chain = chainOf(state, gameData).map((milestone) => milestone.id);
    expect(chain.at(-1)).toBe('firstSteel');
    expect(canEverBeUnlocked(state, gameData, 'clayPit')).toBe(false);
    expect(chapterEndingFor('firstSteel', true).body).toMatch(/new island/);
    expect(chapterEndingFor('firstSteel', false).body).not.toMatch(/older chart/);
  });

  it('a world without the copper island ends its story at the street of townhouses', () => {
    const state = createNewGame(testSeed, fourIslandData);
    const chain = chainOf(state, gameData).map((milestone) => milestone.id);
    expect(chain.at(-1)).toBe('brickStreet');
    expect(canEverBeUnlocked(state, gameData, 'copperMine')).toBe(false);
    expect(chapterEndingFor('brickStreet', true).body).toMatch(/older chart/);
    expect(chapterEndingFor('brickStreet', false).body).not.toMatch(/older chart/);
  });

  it('a world without the sky island ends its story at the town clock, with the airship dock still to build', () => {
    const state = createNewGame(testSeed, fiveIslandData);
    const chain = chainOf(state, gameData).map((milestone) => milestone.id);
    expect(chain.at(-1)).toBe('townClock');
    expect(canEverBeUnlocked(state, gameData, 'crystalMine')).toBe(false);
    expect(canEverBeUnlocked(state, gameData, 'airshipDock')).toBe(true);
    expect(chapterEndingFor('townClock', true).body).toMatch(/new game/);
    expect(chapterEndingFor('townClock', false).body).not.toMatch(/new game/);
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

  it('First steel closes the chapter with steel in the home stores, and the shoals come next', () => {
    const state = worldAt('firstSteel');
    expect(currentMilestone(state, gameData)?.id).toBe('firstSteel');
    expect(chapterStandingOf(state, gameData, 'firstSteel')).toEqual({ chapter: 2, goalNumber: 4, goalsInChapter: 4 });
    homeDepot(state).storage = { iron: 60, coal: 60 };
    expect(isReached(state, 'firstSteel')).toBe(false);
    homeDepot(state).storage = { steel: amountAsked('firstSteel') };
    expect(isReached(state, 'firstSteel')).toBe(true);
    expect(currentMilestone(state, gameData)?.id).toBe('reedShoals');
  });
});

describe('chapter 3', () => {
  it('The reed shoals asks for a finished harbour there and opens the clay pit', () => {
    const state = worldAt('reedShoals');
    expect(isReached(state, 'reedShoals')).toBe(false);
    const shoals = requireValue(state.islands[islandIdFor('clay')], 'clay shoals');
    constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, shoals, 'shore'));
    expect(isReached(state, 'reedShoals')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'clayPit')).toBe(true);
  });

  it('Clay comes home counts clay in the home stores only', () => {
    const state = worldAt('clayHome');
    const shoals = requireValue(state.islands[islandIdFor('clay')], 'clay shoals');
    const harbour = constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, shoals, 'shore'));
    harbour.storage = { clay: amountAsked('clayHome') };
    expect(isReached(state, 'clayHome')).toBe(false);
    homeDepot(state).storage = { clay: amountAsked('clayHome') };
    expect(isReached(state, 'clayHome')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'brickworks')).toBe(true);
  });

  it('First bricks asks for bricks in the home stores and opens the townhouse', () => {
    const state = worldAt('firstBricks');
    expect(isBuildingUnlocked(state, gameData, 'townhouse')).toBe(false);
    homeDepot(state).storage = { bricks: amountAsked('firstBricks') };
    expect(isReached(state, 'firstBricks')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'townhouse')).toBe(true);
  });

  it('A street of townhouses counts finished townhouses on the home island, and the copper island comes next', () => {
    const state = worldAt('brickStreet');
    const raise = (island: Island) => constructBuilding(state, gameData, 'townhouse', findFreeTileOfTerrain(state, island, 'grass'));
    raise(ironIsland(state));
    raise(homeIsland(state));
    raise(homeIsland(state));
    expect(isReached(state, 'brickStreet')).toBe(false);
    raise(homeIsland(state));
    expect(isReached(state, 'brickStreet')).toBe(true);
    expect(currentMilestone(state, gameData)?.id).toBe('greenIsle');
    expect(chapterEndingFor('brickStreet', false).body).toMatch(/chapter three/);
  });
});

describe('chapter 4', () => {
  it('The green isle asks for a finished harbour there and opens the copper mine', () => {
    const state = worldAt('greenIsle');
    expect(isReached(state, 'greenIsle')).toBe(false);
    expect(isBuildingUnlocked(state, gameData, 'copperMine')).toBe(false);
    const isle = requireValue(state.islands[islandIdFor('copper')], 'copper island');
    constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, isle, 'shore'));
    expect(isReached(state, 'greenIsle')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'copperMine')).toBe(true);
  });

  it('Copper comes home counts copper in the home stores only, and opens the brassworks', () => {
    const state = worldAt('copperHome');
    const isle = requireValue(state.islands[islandIdFor('copper')], 'copper island');
    const harbour = constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, isle, 'shore'));
    harbour.storage = { copper: amountAsked('copperHome') };
    expect(isReached(state, 'copperHome')).toBe(false);
    homeDepot(state).storage = { copper: amountAsked('copperHome') };
    expect(isReached(state, 'copperHome')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'brassworks')).toBe(true);
  });

  it('First brass asks for what the clock tower takes, and opens it', () => {
    const state = worldAt('firstBrass');
    expect(amountAsked('firstBrass')).toBe(gameData.buildings.clockTower.constructionCost.brass);
    expect(isBuildingUnlocked(state, gameData, 'clockTower')).toBe(false);
    homeDepot(state).storage = { brass: amountAsked('firstBrass') };
    expect(isReached(state, 'firstBrass')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'clockTower')).toBe(true);
  });

  it('The town clock asks for a finished tower on the home island, and closes the chapter, and the sky comes next', () => {
    const state = worldAt('townClock');
    const raise = (island: Island) => constructBuilding(state, gameData, 'clockTower', findFreeTileOfTerrain(state, island, 'grass'));
    raise(ironIsland(state));
    const tower = raise(homeIsland(state));
    tower.construction = { workDoneSeconds: 0, workRequiredSeconds: 1, builderWorkerIds: [] };
    expect(isReached(state, 'townClock')).toBe(false);
    tower.construction = null;
    expect(isReached(state, 'townClock')).toBe(true);
    expect(currentMilestone(state, gameData)?.id).toBe('raiseTheDock');
    expect(chapterEndingFor('townClock', false).body).toMatch(/chapter four/);
  });
});

describe('chapter 5', () => {
  it('Raise the airship dock asks for a finished dock on the home island', () => {
    const state = worldAt('raiseTheDock');
    constructBuilding(state, gameData, 'airshipDock', findFreeTileOfTerrain(state, ironIsland(state), 'grass'));
    expect(isReached(state, 'raiseTheDock')).toBe(false);
    constructBuilding(state, gameData, 'airshipDock', findFreeTileOfTerrain(state, homeIsland(state), 'grass'));
    expect(isReached(state, 'raiseTheDock')).toBe(true);
    expect(currentMilestone(state, gameData)?.id).toBe('firstFlight');
  });

  it('First flight asks for goods set down on the sky island, and opens the crystal mine', () => {
    const state = worldAt('firstFlight');
    expect(isReached(state, 'firstFlight')).toBe(false);
    expect(isBuildingUnlocked(state, gameData, 'crystalMine')).toBe(false);
    state.statistics.goodsLandedByShipsByIslandId[islandIdFor('sky')] = amountAsked('firstFlight');
    expect(isReached(state, 'firstFlight')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'crystalMine')).toBe(true);
  });

  it('The crystal comes home counts aether in the home stores only, and closes the story', () => {
    const state = worldAt('crystalHome');
    const sky = requireValue(state.islands[islandIdFor('sky')], 'sky island');
    const dock = constructBuilding(state, gameData, 'airshipDock', findFreeTileOfTerrain(state, sky, 'grass'));
    dock.storage = { aether: amountAsked('crystalHome') };
    expect(isReached(state, 'crystalHome')).toBe(false);
    homeDepot(state).storage = { aether: amountAsked('crystalHome') };
    expect(isReached(state, 'crystalHome')).toBe(true);
    expect(currentMilestone(state, gameData)).toBeNull();
    expect(chapterEndingFor('crystalHome', true).body).toMatch(/chapter five/);
  });
});
