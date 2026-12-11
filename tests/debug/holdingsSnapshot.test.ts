// @ts-nocheck -- awaiting interface port: written for the old transport model; see tests/helpers/skipReasons.ts.
// Snapshots of where goods are, taken from real game states, and the
// movement recorder reading a running simulation through them.

import { describe, expect, it } from 'vitest';
import { skippedUntilInterfacePort } from '../helpers/skipReasons';
import { gameData } from '../../src/game-data';
import { takeHoldingsSnapshot } from '../../src/debug/movements/holdingsSnapshot';
import { MovementRecorder, movementLogCapacity } from '../../src/debug/movements/MovementRecorder';
import { Simulation } from '../../src/simulation';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import type { CargoLoad, TrainLine } from '../../src/simulation/GameState';
import { homeDepot, testSeed } from '../helpers/testWorld';

describe.skip(skippedUntilInterfacePort('takeHoldingsSnapshot'), () => {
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
    const state = createNewGame(testSeed);
    const depot = homeDepot(state);
    const cargo: CargoLoad[] = [
      { resource: 'stone', amount: 4, destinationStationId: 'building-90' },
      { resource: 'wood', amount: 2, destinationStationId: 'building-91' },
      { resource: 'stone', amount: 1, destinationStationId: 'building-91' },
    ];
    const line = {
      id: 'trainLine-7',
      stopStationIds: [depot.id],
      trackSegmentIds: [],
      train: { distanceAlongRouteTiles: 0, travelDirection: 'towardsLastStop', stoppedAt: null, cargo, passengerWorkerIds: [], position: depot.tile, previousPosition: depot.tile },
    } satisfies TrainLine;
    state.trainLines[line.id] = line;
    const holders = takeHoldingsSnapshot(state, gameData).holders;
    expect(holders.get('trainLine-7>building-90')?.amounts).toEqual({ stone: 4 });
    expect(holders.get('trainLine-7>building-91')?.amounts).toEqual({ wood: 2, stone: 1 });
    expect(holders.get('trainLine-7>building-91')?.islandId).toBe(depot.islandId);
  });

  it('tolerates a state saved before construction sites and railways existed', () => {
    const state = createNewGame(testSeed);
    for (const building of Object.values(state.buildings)) {
      delete (building as { construction?: unknown }).construction;
    }
    expect(() => takeHoldingsSnapshot(state, gameData)).not.toThrow();
  });
});

describe.skip(skippedUntilInterfacePort('MovementRecorder'), () => {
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
});
