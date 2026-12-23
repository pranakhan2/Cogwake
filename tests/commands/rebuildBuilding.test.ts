// Rebuilding a cottage as a townhouse in place: what it costs, when it is
// refused, and that its people stay at home, fed and employed, throughout.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { rebuildCost, type Building, type CommandResult, type GameState } from '../../src/simulation';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { moveResidentsIn } from '../../src/simulation/population/housing';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { Simulation } from '../../src/simulation/Simulation';
import { createGameWithEverythingUnlocked, findFreeTileOfTerrain, homeDepot, homeIsland, requireValue } from '../helpers/testWorld';

const plenty = { wood: 100, stone: 100, food: 100, bricks: 50 };
const secondsLongEnoughToRebuild = 120;

function homeWithACottage(): { simulation: Simulation; cottage: Building } {
  const state = createGameWithEverythingUnlocked();
  homeDepot(state).storage = { ...plenty };
  const cottage = constructBuilding(state, gameData, 'cottage', findFreeTileOfTerrain(state, homeIsland(state), 'grass'));
  moveResidentsIn(state, cottage, gameData.buildings.cottage.housing?.residentCount ?? 0);
  return { simulation: new Simulation(state), cottage };
}

function rebuild(simulation: Simulation, building: Building): CommandResult {
  return simulation.submit({ kind: 'rebuildBuilding', buildingId: building.id, buildingKind: 'townhouse' });
}

function play(simulation: Simulation, seconds: number, eachSecond: (state: GameState) => void = () => undefined): void {
  for (let second = 0; second < seconds; second += 1) {
    simulation.advance(1);
    eachSecond(simulation.state);
  }
}

describe('rebuilding a cottage as a townhouse', () => {
  it('costs only what a townhouse needs beyond the cottage', () => {
    const { simulation, cottage } = homeWithACottage();
    const cost = rebuildCost(gameData, 'cottage', 'townhouse');
    expect(cost).toEqual({ bricks: gameData.buildings.townhouse.constructionCost.bricks });
    expect(rebuild(simulation, cottage).succeeded).toBe(true);
    expect(homeDepot(simulation.state).storage).toEqual({ ...plenty, bricks: plenty.bricks - (cost.bricks ?? 0) });
  });

  it('keeps its residents at home the whole time, then has beds for more on the same tile', () => {
    const { simulation, cottage } = homeWithACottage();
    const residents = [...(cottage.housing?.residentWorkerIds ?? [])];
    expect(residents.length).toBeGreaterThan(0);
    rebuild(simulation, cottage);
    play(simulation, secondsLongEnoughToRebuild, (state) => {
      expect(state.buildings[cottage.id]?.housing?.residentWorkerIds).toEqual(expect.arrayContaining(residents));
    });
    const townhouse = requireValue(simulation.state.buildings[cottage.id], 'the rebuilt home');
    expect(townhouse).toMatchObject({ kind: 'townhouse', tile: cottage.tile });
    expect(townhouse.rebuild).toBeUndefined();
    expect(residents.every((id) => simulation.state.workers[id]?.homeId === cottage.id)).toBe(true);
  });

  it('is refused for other buildings, twice over, and without the bricks', () => {
    const { simulation, cottage } = homeWithACottage();
    expect(rebuild(simulation, homeDepot(simulation.state))).toMatchObject({ refusal: { reason: 'cannotBeRebuilt' } });
    homeDepot(simulation.state).storage.bricks = 1;
    expect(rebuild(simulation, cottage)).toMatchObject({ refusal: { reason: 'cannotAfford' } });
    homeDepot(simulation.state).storage.bricks = plenty.bricks;
    rebuild(simulation, cottage);
    expect(rebuild(simulation, cottage)).toMatchObject({ refusal: { reason: 'alreadyBeingRebuilt' } });
  });

  it('gives everything back when demolished half way', () => {
    const { simulation, cottage } = homeWithACottage();
    rebuild(simulation, cottage);
    simulation.submit({ kind: 'demolishBuilding', buildingId: cottage.id });
    const { wood = 0, stone = 0 } = gameData.buildings.cottage.constructionCost;
    expect(homeDepot(simulation.state).storage).toMatchObject({ bricks: plenty.bricks, wood: plenty.wood + wood, stone: plenty.stone + stone });
  });

  it('is saved and loaded half way, and then finishes', () => {
    const { simulation, cottage } = homeWithACottage();
    rebuild(simulation, cottage);
    play(simulation, 5);
    const result = loadGameFromJson(saveGameToJson(simulation.state), gameData);
    if (!result.loaded) {
      throw new Error(result.problem);
    }
    expect(result.state.buildings[cottage.id]?.rebuild?.workDoneSeconds).toBeGreaterThan(0);
    const later = new Simulation(result.state);
    play(later, secondsLongEnoughToRebuild);
    expect(later.state.buildings[cottage.id]?.kind).toBe('townhouse');
  });
});
