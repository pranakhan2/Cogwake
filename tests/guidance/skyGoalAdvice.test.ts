// Ada's advice for chapter 5: whatever the dock still wants made, a dock by
// the stores, then one on the sky island though nobody has ever been there,
// then the airship, its load, and a mine on the crystal.

import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId, type ResourceAmounts } from '../../src/game-data';
import type { Advice } from '../../src/interface/guidance/adviceTypes';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { islandIdFor, type Building, type GameState } from '../../src/simulation';
import { checkMilestones } from '../../src/simulation/progression/milestoneSystem';
import { Simulation } from '../../src/simulation/Simulation';
import { tileAt } from '../../src/simulation/world/tileMap';
import { homeDepot, requireValue, testSeed } from '../helpers/testWorld';
import { startOfChapterFive } from './chapterFiveStart';

const rich: ResourceAmounts = { wood: 60, stone: 60, food: 60, steel: 60, bricks: 60, brass: 60 };

function onGoal(goal: MilestoneId, stores: ResourceAmounts): GameState {
  const state = startOfChapterFive(testSeed);
  const index = gameData.milestones.findIndex((milestone) => milestone.id === goal);
  state.progression.completedMilestoneIds = gameData.milestones.slice(0, index).map((milestone) => milestone.id);
  homeDepot(state).storage = { ...stores };
  // As the first tick of the goal does: works out how far along it is.
  checkMilestones(state, gameData);
  return state;
}

function advise(state: GameState): Advice {
  return adviseOnCurrentGoal(state, gameData);
}

/** Does what the advice says with a building, and finishes it at once. */
function raiseAsAdvised(simulation: Simulation): Building {
  const { action } = advise(simulation.state);
  if (action?.kind !== 'build') {
    throw new Error('expected a building to be suggested');
  }
  const site = requireValue(suggestedSites(simulation.state, gameData, action)[0], 'a site');
  const result = simulation.submit({ kind: 'placeBuilding', buildingKind: action.buildingKind, tile: site });
  const building = requireValue(result.succeeded && result.createdId !== null ? simulation.state.buildings[result.createdId] : undefined, action.buildingKind);
  building.construction = null;
  return building;
}

describe('advice for Raise the airship dock', () => {
  it('asks for whatever the dock still lacks', () => {
    expect(advise(onGoal('raiseTheDock', { ...rich, bricks: 0, clay: 30, coal: 30 })).id).toBe('buildBrickworks');
    expect(advise(onGoal('raiseTheDock', { ...rich, brass: 0, copper: 30, coal: 30 })).id).toBe('buildBrassworks');
    expect(advise(onGoal('raiseTheDock', { ...rich, steel: 0, iron: 30, coal: 30 })).id).toBe('buildSteelworks');
  });

  it('puts the dock on the home island', () => {
    const state = onGoal('raiseTheDock', rich);
    expect(advise(state)).toMatchObject({ id: 'buildHarbourAtHome', action: { kind: 'build', buildingKind: 'airshipDock', islandId: homeDepot(state).islandId } });
  });
});

describe('advice for First flight and The crystal comes home', () => {
  it('goes from dock to dock to airship to load to mine, and says how the first dock gets there', () => {
    const simulation = new Simulation(onGoal('firstFlight', rich));
    raiseAsAdvised(simulation);
    homeDepot(simulation.state).storage = { ...rich };

    const upThere = advise(simulation.state);
    expect(upThere).toMatchObject({ id: 'buildHarbourOverseas', action: { buildingKind: 'airshipDock', islandId: islandIdFor('sky') } });
    expect(upThere.text).toMatch(/home pays/);
    expect(tileAt(simulation.state.map, raiseAsAdvised(simulation).tile)?.islandId).toBe(islandIdFor('sky'));

    homeDepot(simulation.state).storage = { ...rich, brass: 0, copper: 30, coal: 30 };
    expect(advise(simulation.state).id).toBe('buildBrassworks');
    homeDepot(simulation.state).storage = { ...rich };
    const { action } = advise(simulation.state);
    expect(action).toMatchObject({ kind: 'chartSeaRoute', vessel: 'airship' });
    if (action?.kind === 'chartSeaRoute') {
      expect(simulation.submit({ kind: 'createSeaRoute', originHarbourId: action.fromHarbourId, destinationHarbourId: action.toHarbourId }).succeeded).toBe(true);
    }
    expect(advise(simulation.state).action?.kind).toBe('loadShip');
  });
});
