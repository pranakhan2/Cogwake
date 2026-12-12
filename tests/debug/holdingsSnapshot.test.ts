// Snapshots of where goods are, taken from real game states (buildings,
// station platforms, train cars, carts), and the movement recorder reading
// a running simulation through them.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { takeHoldingsSnapshot } from '../../src/debug/movements/holdingsSnapshot';
import { MovementRecorder, movementLogCapacity } from '../../src/debug/movements/MovementRecorder';
import type { Movement } from '../../src/debug/movements/movementTypes';
import { Simulation } from '../../src/simulation';
import { advanceCartSystem } from '../../src/simulation/economy/cartSystem';
import type { GameState } from '../../src/simulation/GameState';
import { advanceRailways } from '../../src/simulation/trains/railwaySystem';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { addStation, addTrain, layFinishedTrack, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId, runTicks } from '../helpers/smallWorld';
import { homeDepot, requireValue, testSeed } from '../helpers/testWorld';

/** A small world with a straight railway along row 2, two stations and one goods train. */
function railwayWorld() {
  const state = createSmallWorld();
  const railway = layFinishedTrack(state, straightRun({ column: 3, row: 2 }, { column: 30, row: 2 }));
  const first = addStation(state, { column: 6, row: 2 });
  const second = addStation(state, { column: 24, row: 2 });
  const train = addTrain(state, railway, ['goodsWagon', 'goodsWagon'], { column: 10, row: 2 });
  return { state, railway, first, second, train };
}

function described(movement: Movement): string {
  return `${movement.kind} ${movement.amount} ${movement.resource} ${movement.from?.label ?? '-'} > ${movement.to?.label ?? '-'}`;
}

/** Runs the systems one tick at a time, letting the recorder look after each, as the debug mode does after a frame. */
function runObserved(state: GameState, recorder: MovementRecorder, ticks: number, systems: Parameters<typeof runTicks>[2]): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    runTicks(state, 1, systems);
    state.tick += 1;
    recorder.observe();
  }
}

describe('takeHoldingsSnapshot', () => {
  it('copies every building storage, so later changes to the world do not alter the snapshot', () => {
    const state = createNewGame(testSeed);
    const depot = homeDepot(state);
    const snapshot = takeHoldingsSnapshot(state, gameData);
    const woodBefore = snapshot.holders.get(depot.id)?.amounts.wood;
    depot.storage.wood = (depot.storage.wood ?? 0) + 100;
    expect(snapshot.holders.get(depot.id)?.amounts.wood).toBe(woodBefore);
    expect(snapshot.holders.get(depot.id)?.role).toBe('storehouse');
    expect(snapshot.tick).toBe(state.tick);
  });

  it('keeps one holder per train destination, so each load shows where it is going', () => {
    const { state, first, second, train } = railwayWorld();
    train.cargo = [
      { resource: 'stone', amount: 4, destinationStationId: first.id },
      { resource: 'wood', amount: 2, destinationStationId: second.id },
      { resource: 'stone', amount: 1, destinationStationId: second.id },
    ];
    const holders = takeHoldingsSnapshot(state, gameData).holders;
    expect(holders.get(`${train.id}>${first.id}`)?.amounts).toEqual({ stone: 4 });
    const forSecond = holders.get(`${train.id}>${second.id}`);
    expect(forSecond?.amounts).toEqual({ wood: 2, stone: 1 });
    expect(forSecond?.islandId).toBe(homeIslandId);
    expect(forSecond?.label).toMatch(/^train #\d+ for station #\d+$/);
  });

  it("holds each station's platform goods under the station's own name", () => {
    const { state, first } = railwayWorld();
    first.storage = { food: 7 };
    const platform = takeHoldingsSnapshot(state, gameData).holders.get(first.id);
    expect(platform).toMatchObject({ role: 'station', amounts: { food: 7 }, tile: first.tile, buildingId: null });
    expect(platform?.label).toMatch(/^station #\d+$/);
  });

  it('holds every cart, named after its home, with the places its job names as partners', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    build(state, 'lumberCamp', 8, 5, { wood: 5 });
    advanceCartSystem(state, gameData);
    const carts = [...takeHoldingsSnapshot(state, gameData).holders.values()].filter((holder) => holder.role === 'cart');
    expect(carts).toHaveLength(gameData.roads.carts.cartsPerStorehouse);
    expect(carts.map((cart) => cart.label)).toContain(`cart 1 of depot ${depot.id.replace('building-', '#')}`);
    expect(carts.every((cart) => cart.partnerKeys.includes(depot.id))).toBe(true);
  });

  it('tolerates a state saved before construction sites existed', () => {
    const state = createNewGame(testSeed);
    for (const building of Object.values(state.buildings)) {
      delete (building as { construction?: unknown }).construction;
    }
    expect(() => takeHoldingsSnapshot(state, gameData)).not.toThrow();
  });
});

describe('MovementRecorder', () => {
  it('records the goods a debug change adds as added by debug', () => {
    const simulation = new Simulation(createNewGame(testSeed));
    const recorder = new MovementRecorder(() => simulation.state, gameData);
    homeDepot(simulation.state).storage.stone = (homeDepot(simulation.state).storage.stone ?? 0) + 7;
    recorder.observe('debugTool');
    expect(recorder.entries.map((movement) => `${movement.kind} ${movement.amount} ${movement.resource}`)).toEqual(['addedByDebug 7 stone']);
  });

  it('logs nothing while paused', () => {
    const simulation = new Simulation(createNewGame(testSeed));
    const recorder = new MovementRecorder(() => simulation.state, gameData);
    recorder.setPaused(true);
    homeDepot(simulation.state).storage.wood = 0;
    recorder.observe('debugTool');
    expect(recorder.entries).toEqual([]);
  });

  it('keeps at most its capacity of entries, dropping the oldest', () => {
    const simulation = new Simulation(createNewGame(testSeed));
    const recorder = new MovementRecorder(() => simulation.state, gameData);
    const depot = homeDepot(simulation.state);
    for (let change = 0; change < movementLogCapacity + 10; change += 1) {
      depot.storage.iron = (change + 1) % 2;
      recorder.observe('debugTool');
    }
    expect(recorder.entries).toHaveLength(movementLogCapacity);
    expect(recorder.entries[recorder.entries.length - 1]?.sequence).toBe(movementLogCapacity + 9);
  });

  it("follows goods a depot's cart fetches from a producer and puts down at the depot", () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    const camp = build(state, 'lumberCamp', 8, 5, { wood: gameData.roads.carts.loadUnits });
    const recorder = new MovementRecorder(() => state, gameData);
    runObserved(state, recorder, 600, [advanceCartSystem]);
    const log = recorder.entries.map(described);
    const campName = camp.id.replace('building-', 'lumberCamp #');
    const depotName = depot.id.replace('building-', 'depot #');
    expect(log).toHaveLength(2);
    expect(log[0]).toMatch(new RegExp(`^collected 5 wood ${campName} > cart \\d of ${depotName}$`));
    expect(log[1]).toMatch(new RegExp(`^unloadedFromCart 5 wood cart \\d of ${depotName} > ${depotName}$`));
  });

  it('follows goods a train loads from one platform and unloads onto another', () => {
    const { state, first, second, train } = railwayWorld();
    first.storage = { stone: 10 };
    train.overrides.stationCargoOrders[first.id] = { mustLoad: ['stone'], mustNotLoad: [], leaveAboard: [] };
    const recorder = new MovementRecorder(() => state, gameData);
    runObserved(state, recorder, 1200, [advanceRailways]);
    const log = recorder.entries.map(described);
    const trainCar = `train ${train.id.replace('train-', '#')} for station ${second.id.replace('railwayStation-', '#')}`;
    expect(log).toContain(`loaded 10 stone station ${first.id.replace('railwayStation-', '#')} > ${trainCar}`);
    expect(log).toContain(`unloaded 10 stone ${trainCar} > station ${second.id.replace('railwayStation-', '#')}`);
    expect(requireValue(state.railways[homeIslandId], 'railway').stations[second.id]?.storage.stone).toBe(10);
  });
});
