import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { demolishBuilding } from '../../src/simulation/commands/demolishBuilding';
import type { Building, GameState, Worker, WorkerActivity } from '../../src/simulation/GameState';
import { advanceCommuting } from '../../src/simulation/population/commutingSystem';
import { assignJobs } from '../../src/simulation/population/jobAssignmentSystem';
import { removeTrainCommand } from '../../src/simulation/commands/trainCommands';
import { advanceRailways } from '../../src/simulation/trains/railwaySystem';
import { addStation, addTrain, layFinishedLoop, loopAlong, removeAllTrains } from '../helpers/railwayWorld';
import { build, createSmallWorld, employ, residentsOf, runTicks, runUntil, ticksIn } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

const workers = gameData.workers;
const commutingSystems = [assignJobs, advanceCommuting];
const trainCommutingSystems = [assignJobs, advanceCommuting, advanceRailways];
const walkingPace = gameData.roads.walkingPace.offRoadTilesPerSecond;

function firstResident(state: GameState, cottage: Building): Worker {
  return requireValue(residentsOf(state, cottage)[0], 'first resident');
}

function journeyPurposeOf(activity: WorkerActivity): string | null {
  return 'journey' in activity ? activity.journey.purpose : null;
}

/** The activities a worker goes through, each listed once when it begins. */
function recordDay(state: GameState, worker: Worker, seconds: number): string[] {
  const activities: string[] = [];
  for (let tick = 0; tick < ticksIn(seconds); tick += 1) {
    runTicks(state, 1, commutingSystems);
    const purpose = journeyPurposeOf(worker.activity);
    const description = purpose === null ? worker.activity.kind : `${worker.activity.kind} ${purpose}`;
    if (activities[activities.length - 1] !== description) {
      activities.push(description);
    }
  }
  return activities;
}

/** A cottage at (5, 5) whose first resident works at a lumber camp `distanceTiles` east of it, on foot. */
function walkingCommute(distanceTiles = 4) {
  const state = createSmallWorld();
  const cottage = build(state, 'cottage', 5, 5);
  const workplace = build(state, 'lumberCamp', 5 + distanceTiles, 5);
  const worker = firstResident(state, cottage);
  employ(worker, workplace);
  return { state, cottage, workplace, worker };
}

/**
 * A cottage whose resident must walk to a station, ride, and walk on to a far
 * lumber camp: a loop with its north side along row 7, a station two tiles
 * from the cottage and one beside the camp, and one passenger train (in
 * place of the free first train, so it is the only one).
 */
function trainCommute() {
  const state = createSmallWorld();
  const cottage = build(state, 'cottage', 5, 5);
  const railway = layFinishedLoop(state, loopAlong({ column: 2, row: 7 }, { column: 34, row: 7 }, 3));
  removeAllTrains(railway);
  const boardingStation = addStation(state, { column: 6, row: 7 });
  const alightingStation = addStation(state, { column: 26, row: 7 });
  const train = addTrain(state, railway, ['passengerCarriage'], { column: 10, row: 7 });
  const workplace = build(state, 'lumberCamp', 27, 5);
  const worker = firstResident(state, cottage);
  employ(worker, workplace);
  return { state, cottage, workplace, worker, train, boardingStation, alightingStation };
}

function removeTheTrain(state: GameState, trainId: string): void {
  expect(removeTrainCommand(state, gameData, { kind: 'removeTrain', trainId }).succeeded).toBe(true);
}

describe('commutingSystem', () => {
  it("a worker's day: travel to work, work a shift, travel home, rest", () => {
    const { state, worker } = walkingCommute();
    const walkSeconds = 4 / walkingPace;
    const daySeconds = walkSeconds + workers.shiftLengthSeconds + walkSeconds + workers.restLengthSeconds;
    expect(recordDay(state, worker, daySeconds + 1)).toEqual([
      'walking toWork',
      'atWork',
      'walking toHome',
      'atHome',
      'walking toWork',
    ]);
  });

  it('a shift lasts shiftLengthSeconds and a rest restLengthSeconds', () => {
    const { state, worker } = walkingCommute();
    runUntil(state, () => worker.activity.kind === 'atWork', commutingSystems);
    const shiftTicks = runUntil(state, () => worker.activity.kind !== 'atWork', commutingSystems);
    expect(shiftTicks).toBe(ticksIn(workers.shiftLengthSeconds));
    runUntil(state, () => worker.activity.kind === 'atHome', commutingSystems);
    const restTicks = runUntil(state, () => worker.activity.kind !== 'atHome', commutingSystems);
    expect(restTicks).toBe(ticksIn(workers.restLengthSeconds));
  });

  it.each([
    [90, 20],
    [73.3, 12.7],
  ])('a shift of %d s and a rest of %d s last exactly that many ticks, without rounding drift', (shiftSeconds, restSeconds) => {
    const data = { ...gameData, workers: { ...workers, shiftLengthSeconds: shiftSeconds, restLengthSeconds: restSeconds } };
    const { state, worker } = walkingCommute();
    runUntil(state, () => worker.activity.kind === 'atWork', commutingSystems, 10_000, data);
    expect(runUntil(state, () => worker.activity.kind !== 'atWork', commutingSystems, 10_000, data)).toBe(
      Math.round(shiftSeconds * data.simulation.ticksPerSecond),
    );
    runUntil(state, () => worker.activity.kind === 'atHome', commutingSystems, 10_000, data);
    expect(runUntil(state, () => worker.activity.kind !== 'atHome', commutingSystems, 10_000, data)).toBe(
      Math.round(restSeconds * data.simulation.ticksPerSecond),
    );
  });

  it('workers walk off-road at the walking pace', () => {
    const { state, worker } = walkingCommute(6);
    runTicks(state, 1, commutingSystems);
    runTicks(state, ticksIn(2), commutingSystems);
    expect(worker.position.column).toBeCloseTo(5 + 2 * walkingPace);
    expect(worker.position.row).toBe(5);
  });

  it('arrives on the workplace tile and goes home to the cottage tile', () => {
    const { state, worker, workplace, cottage } = walkingCommute();
    runUntil(state, () => worker.activity.kind === 'atWork', commutingSystems);
    expect(worker.position).toEqual(workplace.tile);
    runUntil(state, () => worker.activity.kind === 'atHome', commutingSystems);
    expect(worker.position).toEqual(cottage.tile);
  });

  it('unemployed workers stay at home', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    runTicks(state, ticksIn(120), commutingSystems);
    for (const worker of residentsOf(state, cottage)) {
      expect(worker.activity.kind).toBe('atHome');
      expect(worker.position).toEqual(cottage.tile);
    }
  });

  it('beyond walking range: walk to the station, wait for the train, ride, walk from the alighting station', () => {
    const { state, worker, workplace, boardingStation } = trainCommute();
    runUntil(state, () => worker.activity.kind === 'waitingForTrain', trainCommutingSystems);
    expect(worker.position).toEqual(boardingStation.tile);
    runUntil(state, () => worker.activity.kind === 'ridingTrain', trainCommutingSystems);
    runUntil(state, () => worker.activity.kind === 'walking', trainCommutingSystems);
    expect(journeyPurposeOf(worker.activity)).toBe('toWork');
    runUntil(state, () => worker.activity.kind === 'atWork', trainCommutingSystems);
    expect(worker.position).toEqual(workplace.tile);
  });

  it('after the shift, a train commuter rides home the same way', () => {
    const { state, worker, cottage, alightingStation } = trainCommute();
    runUntil(state, () => worker.activity.kind === 'atWork', trainCommutingSystems);
    runUntil(state, () => worker.activity.kind === 'ridingTrain', trainCommutingSystems);
    expect(journeyPurposeOf(worker.activity)).toBe('toHome');
    // Aboard, the worker moves with the train, which stands at the station they boarded at.
    expect(Math.hypot(worker.position.column - alightingStation.tile.column, worker.position.row - alightingStation.tile.row)).toBeLessThan(1);
    runUntil(state, () => worker.activity.kind === 'atHome', trainCommutingSystems);
    expect(worker.position).toEqual(cottage.tile);
  });

  it('idle workers go home', () => {
    const { state, worker, cottage } = walkingCommute();
    worker.workplaceId = null;
    worker.activity = { kind: 'idle' };
    worker.position = { column: 9, row: 7 };
    runTicks(state, 1, [advanceCommuting]);
    expect(worker.activity.kind).toBe('walking');
    runUntil(state, () => worker.activity.kind === 'atHome', [advanceCommuting]);
    expect(worker.position).toEqual(cottage.tile);
  });

  it('a worker whose workplace is demolished on the way stops, turns idle and goes home', () => {
    const { state, worker, workplace } = walkingCommute(6);
    runTicks(state, ticksIn(1), commutingSystems);
    demolishBuilding(state, gameData, { kind: 'demolishBuilding', buildingId: workplace.id });
    expect(worker.activity.kind).toBe('idle');
    runTicks(state, 1, [advanceCommuting]);
    expect(journeyPurposeOf(worker.activity)).toBe('toHome');
    runUntil(state, () => worker.activity.kind === 'atHome', [advanceCommuting]);
    expect(worker.workplaceId).toBeNull();
  });

  it('a passenger whose workplace was demolished during the ride turns idle when set down', () => {
    const { state, worker, workplace } = trainCommute();
    runUntil(state, () => worker.activity.kind === 'ridingTrain', trainCommutingSystems);
    demolishBuilding(state, gameData, { kind: 'demolishBuilding', buildingId: workplace.id });
    expect(worker.activity.kind).toBe('ridingTrain');
    runUntil(state, () => worker.activity.kind !== 'ridingTrain', [advanceRailways]);
    expect(worker.activity.kind).toBe('idle');
  });

  it('a worker waiting for a train when the last train is removed turns idle, goes home, and gives up the job it reached', () => {
    const { state, worker, workplace, train } = trainCommute();
    runUntil(state, () => worker.activity.kind === 'waitingForTrain', trainCommutingSystems);
    removeTheTrain(state, train.id);
    runTicks(state, 1, [advanceCommuting]);
    expect(worker.activity.kind).toBe('idle');
    runUntil(state, () => worker.activity.kind === 'atHome', [advanceCommuting]);
    runTicks(state, ticksIn(workers.restLengthSeconds), [advanceCommuting]);
    expect(worker.workplaceId).toBeNull();
    expect(workplace.assignedWorkerIds).not.toContain(worker.id);
    expect(worker.activity.kind).toBe('atHome');
  });

  it('with no route left, a worker walks the whole way home', () => {
    const { state, worker, cottage, train } = trainCommute();
    runUntil(state, () => worker.activity.kind === 'atWork', trainCommutingSystems);
    removeTheTrain(state, train.id);
    runUntil(state, () => worker.activity.kind === 'walking', [advanceCommuting]);
    const activity = worker.activity;
    expect(activity.kind === 'walking' && activity.journey.legs.map((leg) => leg.kind)).toEqual(['walk']);
    runUntil(state, () => worker.activity.kind === 'atHome', [advanceCommuting]);
    expect(worker.position).toEqual(cottage.tile);
  });

  it('a train that hands a worker back past the last leg leaves them arrived', () => {
    const { state, worker, workplace } = trainCommute();
    runUntil(state, () => worker.activity.kind === 'ridingTrain', trainCommutingSystems);
    const activity = worker.activity;
    if (activity.kind !== 'ridingTrain') {
      throw new Error('expected the worker to be riding');
    }
    activity.journey.currentLegIndex = activity.journey.legs.length;
    worker.activity = { kind: 'walking', journey: activity.journey, secondsAlongLeg: 0 };
    runTicks(state, 1, [advanceCommuting]);
    expect(worker.activity.kind).toBe('atWork');
    expect(worker.position).toEqual(workplace.tile);
  });
});
