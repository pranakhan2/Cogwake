// When no carts reach the home harbour, waiting for the ship is not advice:
// Ada has the harbour's own camp staffed, or says that the stores are a long
// push away, or that a river cuts them off. Played on prepared starts, whose
// harbour stands apart from the depot with no track between.

import { describe, expect, it } from 'vitest';
import { gameData, type BuildingKind, type MilestoneId, type ResourceAmounts } from '../../src/game-data';
import { cottageToStaff } from '../../src/interface/guidance/producerAdvice';
import type { Advice } from '../../src/interface/guidance/adviceTypes';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { islandIdFor, type Building, type GameState } from '../../src/simulation';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { moveResidentsIn } from '../../src/simulation/population/housing';
import { Simulation } from '../../src/simulation/Simulation';
import { findFreeTileOfTerrain, homeDepot, homeIsland, requireValue } from '../helpers/testWorld';
import { startOfChapterThree } from './chapterThreeStart';

const seedWithACampByTheHarbour = 3;
const seedWithNoneByTheHarbour = 4;
const seedCutInTwoByARiver = 1;
const secondsToFindWork = 20;

function startOn(seed: number, goal: MilestoneId): GameState {
  const state = startOfChapterThree(seed);
  const index = gameData.milestones.findIndex((milestone) => milestone.id === goal);
  state.progression.completedMilestoneIds = gameData.milestones.slice(0, index).map((milestone) => milestone.id);
  return state;
}

function homeHarbourOf(state: GameState): Building {
  return requireValue(Object.values(state.buildings).find((building) => building.kind === 'harbour' && building.islandId === homeIsland(state).id), 'the home harbour');
}

/** A harbour on the shoals and a ship sent for wood, of which the home harbour has none. */
function adviceWithNoWoodAtTheHarbour(seed: number): Advice {
  const state = startOn(seed, 'clayHome');
  const harbour = homeHarbourOf(state);
  harbour.storage = { food: 20, stone: 20 } satisfies ResourceAmounts;
  const shoals = requireValue(state.islands[islandIdFor('clay')], 'the clay shoals');
  const farHarbour = constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, shoals, 'shore'));
  farHarbour.storage = { stone: 20 };
  const simulation = new Simulation(state);
  simulation.submit({ kind: 'createSeaRoute', originHarbourId: harbour.id, destinationHarbourId: farHarbour.id });
  const [route] = Object.values(simulation.state.seaRoutes);
  simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId: requireValue(route, 'the route').id, direction: 'outbound', resources: ['food', 'wood'] });
  return adviseOnCurrentGoal(simulation.state, gameData);
}

describe('a ship waiting for wood at a harbour no carts reach', () => {
  it("asks for hands at the harbour's own lumber camp", () => {
    expect(adviceWithNoWoodAtTheHarbour(seedWithACampByTheHarbour)).toMatchObject({ id: 'nobodyWorksThere', action: { kind: 'build', buildingKind: 'cottage' } });
  });

  it('without a camp there, says the stores are a long push away', () => {
    expect(adviceWithNoWoodAtTheHarbour(seedWithNoneByTheHarbour)).toMatchObject({ id: 'homeHarbourFarFromStores', tone: 'problem' });
  });
});

describe('beds by a harbour that a river parts from all the food', () => {
  it('says the food is cut off instead of waiting for newcomers', () => {
    const state = startOn(seedCutInTwoByARiver, 'firstBricks');
    homeDepot(state).storage.food = 100;
    // Everyone by the depot has moved in: the only spare beds will be those by the harbour.
    for (const home of Object.values(state.buildings).filter((building) => building.housing !== null)) {
      moveResidentsIn(state, home, gameData.buildings[home.kind].housing?.residentCount ?? 0);
    }
    const harbour = homeHarbourOf(state);
    harbour.storage = { clay: 40, coal: 20 };
    const raise = (kind: BuildingKind, action: Parameters<typeof suggestedSites>[2]) =>
      constructBuilding(state, gameData, kind, requireValue(suggestedSites(state, gameData, action)[0], `a site for a ${kind}`));
    const brickworks = raise('brickworks', { kind: 'build', buildingKind: 'brickworks', islandId: harbour.islandId, purpose: { kind: 'collectedBy', hubIds: [harbour.id] } });
    raise('cottage', cottageToStaff(state, gameData, brickworks));
    const simulation = new Simulation(state);
    for (let second = 0; second < secondsToFindWork; second += 1) {
      simulation.advance(1);
    }
    expect(adviseOnCurrentGoal(simulation.state, gameData)).toMatchObject({ id: 'foodCutOff', tone: 'problem' });
  });
});
