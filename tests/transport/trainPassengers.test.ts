import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Building, GameState, Journey, JourneyLeg, TrainLine, Worker } from '../../src/simulation/GameState';
import { requireValue } from '../helpers/testWorld';
import { buildAt, connect, createHandBuiltWorld, runTrainsFor, runTrainsUntil } from './handBuiltWorld';

const strip = ['~~~~~~~~~~~~~~', '~............~', '~............~', '~............~', '~~~~~~~~~~~~~~'];

function commuterWorld() {
  const state = createHandBuiltWorld(strip);
  const cottage = buildAt(state, 'cottage', 1, 3);
  const west = buildAt(state, 'station', 1, 1);
  const east = buildAt(state, 'station', 11, 1);
  const workplace = buildAt(state, 'lumberCamp', 11, 3);
  const line = connect(state, west, east);
  return { state, cottage, west, east, workplace, line };
}

function rideLeg(line: TrainLine, boarding: Building, alighting: Building): JourneyLeg {
  return { kind: 'ride', trainLineId: line.id, boardingStationId: boarding.id, alightingStationId: alighting.id };
}

function walkLeg(from: Building, to: Building): JourneyLeg {
  return { kind: 'walk', path: [from.tile, { column: from.tile.column, row: to.tile.row }, to.tile] };
}

/** Puts the worker at `boarding`, waiting for the journey's current ride leg, as the commuting system would. */
function waitForTrain(worker: Worker, boarding: Building, journey: Journey): void {
  worker.position = { column: boarding.tile.column, row: boarding.tile.row };
  worker.activity = { kind: 'waitingForTrain', journey };
}

function residentOf(state: GameState, cottage: Building, index = 0): Worker {
  return requireValue(state.workers[cottage.housing?.residentWorkerIds[index] ?? ''], 'resident');
}

function journeyToWork(world: ReturnType<typeof commuterWorld>, legs: JourneyLeg[], currentLegIndex: number): Journey {
  return { purpose: 'toWork', destinationBuildingId: world.workplace.id, legs, currentLegIndex };
}

describe('passengers', () => {
  it('boards workers waiting at the station for this line', () => {
    const world = commuterWorld();
    const worker = residentOf(world.state, world.cottage);
    const journey = journeyToWork(
      world,
      [walkLeg(world.cottage, world.west), rideLeg(world.line, world.west, world.east)],
      1,
    );
    waitForTrain(worker, world.west, journey);
    runTrainsFor(world.state, 0.1);
    expect(worker.activity).toEqual({ kind: 'ridingTrain', journey });
    expect(world.line.train.passengerWorkerIds).toEqual([worker.id]);
  });

  it('moves riding passengers with the train', () => {
    const world = commuterWorld();
    const worker = residentOf(world.state, world.cottage);
    waitForTrain(worker, world.west, journeyToWork(world, [rideLeg(world.line, world.west, world.east)], 0));
    runTrainsFor(world.state, gameData.vehicles.train.stopDurationSeconds + 1);
    expect(worker.position).toEqual(world.line.train.position);
    expect(worker.position.column).toBeGreaterThan(world.west.tile.column);
  });

  it('sets passengers down at their alighting station and starts them on the next leg', () => {
    const world = commuterWorld();
    const worker = residentOf(world.state, world.cottage);
    const legs = [rideLeg(world.line, world.west, world.east), walkLeg(world.east, world.workplace)];
    waitForTrain(worker, world.west, journeyToWork(world, legs, 0));
    runTrainsUntil(world.state, () => world.line.train.stoppedAt?.stationId === world.east.id);
    expect(world.line.train.passengerWorkerIds).toEqual([]);
    expect(worker.position).toEqual(world.east.tile);
    expect(worker.activity).toEqual({
      kind: 'walking',
      journey: journeyToWork(world, legs, 1),
      distanceAlongLegTiles: 0,
    });
  });

  it('puts a worker whose ride ends the journey to work straight to work', () => {
    const world = commuterWorld();
    const worker = residentOf(world.state, world.cottage);
    worker.workplaceId = world.workplace.id;
    waitForTrain(worker, world.west, journeyToWork(world, [rideLeg(world.line, world.west, world.east)], 0));
    runTrainsUntil(world.state, () => world.line.train.stoppedAt?.stationId === world.east.id);
    expect(worker.activity).toEqual({ kind: 'atWork', shiftSecondsRemaining: gameData.workers.shiftLengthSeconds });
    expect(worker.position).toEqual(world.workplace.tile);
  });

  it('puts a worker whose ride ends the journey home to rest', () => {
    const world = commuterWorld();
    const worker = residentOf(world.state, world.cottage);
    const journey: Journey = {
      purpose: 'toHome',
      destinationBuildingId: world.cottage.id,
      legs: [rideLeg(world.line, world.west, world.east)],
      currentLegIndex: 0,
    };
    waitForTrain(worker, world.west, journey);
    runTrainsUntil(world.state, () => world.line.train.stoppedAt?.stationId === world.east.id);
    expect(worker.activity).toEqual({ kind: 'atHome', restSecondsRemaining: gameData.workers.restLengthSeconds });
    expect(worker.position).toEqual(world.cottage.tile);
  });

  it("leaves a passenger idle at the station if the journey's destination has gone", () => {
    const world = commuterWorld();
    const worker = residentOf(world.state, world.cottage);
    worker.workplaceId = world.workplace.id;
    waitForTrain(worker, world.west, journeyToWork(world, [rideLeg(world.line, world.west, world.east)], 0));
    runTrainsFor(world.state, 0.1);
    delete world.state.buildings[world.workplace.id];
    runTrainsUntil(world.state, () => world.line.train.stoppedAt?.stationId === world.east.id);
    expect(worker.activity).toEqual({ kind: 'idle' });
    expect(worker.position).toEqual(world.east.tile);
  });

  it("boards no more passengers than the train's passenger capacity", () => {
    const world = commuterWorld();
    for (const column of [3, 5]) {
      buildAt(world.state, 'cottage', column, 3);
    }
    const workers = Object.values(world.state.workers);
    expect(workers.length).toBeGreaterThan(gameData.vehicles.train.passengerCapacity);
    for (const worker of workers) {
      waitForTrain(worker, world.west, journeyToWork(world, [rideLeg(world.line, world.west, world.east)], 0));
    }
    runTrainsFor(world.state, 0.1);
    expect(world.line.train.passengerWorkerIds).toHaveLength(gameData.vehicles.train.passengerCapacity);
    const stillWaiting = workers.filter((worker) => worker.activity.kind === 'waitingForTrain');
    expect(stillWaiting).toHaveLength(workers.length - gameData.vehicles.train.passengerCapacity);
  });

  it("boards only a train heading towards the passenger's alighting station", () => {
    const world = commuterWorld();
    const newFirstStop = buildAt(world.state, 'station', 6, 2);
    // Extending at the front makes the line newFirstStop → west → east.
    connect(world.state, world.west, newFirstStop);
    const worker = residentOf(world.state, world.cottage);
    waitForTrain(worker, world.west, journeyToWork(world, [rideLeg(world.line, world.west, newFirstStop)], 0));
    runTrainsFor(world.state, 0.1);
    expect(world.line.train.travelDirection).toBe('towardsLastStop');
    expect(worker.activity.kind).toBe('waitingForTrain');
    const train = world.line.train;
    runTrainsUntil(
      world.state,
      () => train.stoppedAt?.stationId === world.west.id && train.travelDirection === 'towardsFirstStop',
    );
    runTrainsFor(world.state, 0.1);
    expect(worker.activity.kind).toBe('ridingTrain');
  });

  it('does not board workers waiting for another line', () => {
    const world = commuterWorld();
    const otherLine = connect(
      world.state,
      buildAt(world.state, 'station', 3, 2),
      buildAt(world.state, 'station', 8, 2),
    );
    const worker = residentOf(world.state, world.cottage);
    waitForTrain(worker, world.west, journeyToWork(world, [rideLeg(otherLine, world.west, world.east)], 0));
    runTrainsFor(world.state, 0.1);
    expect(worker.activity.kind).toBe('waitingForTrain');
  });
});
