import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../src/game-data';
import { placeBuilding } from '../src/simulation/commands/placeBuilding';
import { Simulation, simulationSystemsInOrder } from '../src/simulation/Simulation';
import { createNewGame } from '../src/simulation/world/createNewGame';
import {
  createGameWithEverythingUnlocked,
  findFreeTileOfTerrain,
  homeDepot,
  homeIsland,
  requireValue,
  testSeed,
} from './helpers/testWorld';

function newSimulation(data: GameData = gameData): Simulation {
  return new Simulation(createNewGame(testSeed, data), data);
}

describe('Simulation tick accounting', () => {
  it('runs 10 ticks for each second of elapsed time', () => {
    const simulation = newSimulation();
    expect(simulation.advance(1)).toBe(10);
    expect(simulation.state.tick).toBe(10);
  });

  it('keeps the remainder of a partial tick for the next advance', () => {
    const simulation = newSimulation();
    expect(simulation.advance(0.06)).toBe(0);
    expect(simulation.tickProgress).toBeCloseTo(0.6);
    expect(simulation.advance(0.06)).toBe(1);
    expect(simulation.tickProgress).toBeCloseTo(0.2);
    expect(simulation.state.tick).toBe(1);
  });

  it('is not thrown off by floating-point rounding of frame times', () => {
    const simulation = newSimulation();
    for (let frame = 0; frame < 3; frame += 1) {
      simulation.advance(0.1);
    }
    expect(simulation.state.tick).toBe(3);
    const sixtyFramesPerSecond = newSimulation();
    for (let frame = 0; frame < 600; frame += 1) {
      sixtyFramesPerSecond.advance(1 / 60);
    }
    expect(sixtyFramesPerSecond.state.tick).toBe(100);
  });

  it('runs at most maximumTicksPerAdvance ticks and drops the rest of a long pause', () => {
    const simulation = newSimulation();
    expect(simulation.advance(3600)).toBe(gameData.simulation.maximumTicksPerAdvance);
    expect(simulation.tickProgress).toBeLessThan(1);
    expect(simulation.advance(0.1)).toBe(1);
  });

  it('ignores zero, negative and non-finite elapsed time', () => {
    const simulation = newSimulation();
    expect(simulation.advance(0)).toBe(0);
    expect(simulation.advance(-5)).toBe(0);
    expect(simulation.advance(Number.NaN)).toBe(0);
    expect(simulation.advance(Number.POSITIVE_INFINITY)).toBe(0);
    expect(simulation.state.tick).toBe(0);
  });

  it('follows ticksPerSecond from the game data', () => {
    const fasterData: GameData = { ...gameData, simulation: { ...gameData.simulation, ticksPerSecond: 20 } };
    const simulation = newSimulation(fasterData);
    expect(simulation.advance(1)).toBe(20);
  });

  it('remembers where each worker was one tick ago, for smooth drawing', () => {
    const state = createGameWithEverythingUnlocked();
    const result = placeBuilding(state, gameData, {
      kind: 'placeBuilding',
      buildingKind: 'cottage',
      tile: findFreeTileOfTerrain(state, homeIsland(state), 'grass'),
    });
    const cottage = requireValue(result.succeeded && result.createdId ? state.buildings[result.createdId] : null, 'cottage');
    const worker = requireValue(state.workers[cottage.housing?.residentWorkerIds[0] ?? ''], 'worker');
    const simulation = new Simulation(state);
    worker.position = { column: 10.5, row: 7.25 };
    simulation.advance(0.1);
    expect(worker.previousPosition).toEqual({ column: 10.5, row: 7.25 });
  });
});

describe('Simulation commands', () => {
  it('carries out submitted commands against its state', () => {
    const simulation = newSimulation();
    const tile = findFreeTileOfTerrain(simulation.state, homeIsland(simulation.state), 'grass');
    const result = simulation.submit({ kind: 'placeBuilding', buildingKind: 'cottage', tile });
    expect(result.succeeded).toBe(true);
    expect(Object.values(simulation.state.buildings).map((building) => building.kind)).toContain('cottage');
  });

  it('returns the refusal of an invalid command without changing the world', () => {
    const simulation = newSimulation();
    const before = JSON.stringify(simulation.state);
    const result = simulation.submit({ kind: 'demolishBuilding', buildingId: homeDepot(simulation.state).id });
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'lastStorehouseOnIsland' } });
    expect(JSON.stringify(simulation.state)).toBe(before);
  });

  it('answers transport commands that are not built yet with notYetImplemented', () => {
    const simulation = newSimulation();
    const result = simulation.submit({ kind: 'removeSeaRoute', seaRouteId: 'seaRoute-1' });
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'notYetImplemented' } });
  });
});

describe('Simulation system order', () => {
  it('runs every system once per tick in the documented order', () => {
    expect(simulationSystemsInOrder.map((system) => system.name)).toEqual([
      'assignJobs',
      'advanceCommuting',
      'advanceProduction',
      'deliverWithinCatchments',
      'feedCottages',
      'advanceTrains',
      'advanceShips',
      'checkMilestones',
    ]);
  });
});
