// Passengers: the hand-over between the commuting system and the trains.
//
// The commuting system leaves a worker 'waitingForTrain' at the boarding
// station of their journey's current ride leg. While that line's train stands
// at the station and is about to head towards the worker's alighting station,
// the worker boards ('ridingTrain'), up to the train's passenger capacity, and
// moves with the train. At the alighting station the worker gets off, stands
// on the station tile and the journey moves on to its next leg, which they
// start walking. A ride leg that ends the journey ends with the worker
// arriving: at work for a shift, or at home to rest. If the journey's
// destination has gone meanwhile, the worker is left idle there instead, and
// the commuting system sends them home.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { GameState } from '../GameState';
import type { Journey, JourneyLeg, Worker, WorkerActivity } from '../population/workerState';
import { isStopAhead, stopIndexOf } from './trainRoute';
import type { TrainLine } from './transportState';

type RideLeg = Extract<JourneyLeg, { kind: 'ride' }>;

export function setDownPassengersAt(state: GameState, data: GameData, line: TrainLine, station: Building): void {
  const staying: string[] = [];
  for (const workerId of line.train.passengerWorkerIds) {
    const worker = state.workers[workerId];
    if (worker === undefined) {
      continue;
    }
    const leg = currentRideLeg(worker);
    const ridesOn =
      leg !== null && leg.alightingStationId !== station.id && stopIndexOf(line, leg.alightingStationId) >= 0;
    if (ridesOn) {
      staying.push(workerId);
      continue;
    }
    worker.position = { column: station.tile.column, row: station.tile.row };
    // A passenger with no sensible ride leg (which the commuting system never
    // plans) is set down idle rather than carried for ever.
    worker.activity = leg === null ? { kind: 'idle' } : activityAfterRide(state, data, worker);
  }
  line.train.passengerWorkerIds = staying;
}

export function boardWaitingPassengers(state: GameState, data: GameData, line: TrainLine, station: Building): void {
  const train = line.train;
  const boardingStopIndex = stopIndexOf(line, station.id);
  for (const worker of Object.values(state.workers)) {
    if (train.passengerWorkerIds.length >= data.vehicles.train.passengerCapacity) {
      return;
    }
    if (worker.activity.kind !== 'waitingForTrain') {
      continue;
    }
    const leg = currentRideLeg(worker);
    const isWaitingHereForThisLine =
      leg !== null && leg.trainLineId === line.id && leg.boardingStationId === station.id;
    if (!isWaitingHereForThisLine) {
      continue;
    }
    if (isStopAhead(boardingStopIndex, stopIndexOf(line, leg.alightingStationId), train.travelDirection)) {
      worker.activity = { kind: 'ridingTrain', journey: worker.activity.journey };
      train.passengerWorkerIds.push(worker.id);
    }
  }
}

/** Passengers are drawn inside the train, so they share its position. */
export function carryPassengersWithTrain(state: GameState, line: TrainLine): void {
  for (const workerId of line.train.passengerWorkerIds) {
    const worker = state.workers[workerId];
    if (worker !== undefined) {
      worker.position = { column: line.train.position.column, row: line.train.position.row };
    }
  }
}

/** The ride leg the worker's journey is on, if the worker is waiting for or riding a train. */
export function currentRideLeg(worker: Worker): RideLeg | null {
  const activity = worker.activity;
  if (activity.kind !== 'waitingForTrain' && activity.kind !== 'ridingTrain') {
    return null;
  }
  const leg = activity.journey.legs[activity.journey.currentLegIndex];
  return leg?.kind === 'ride' ? leg : null;
}

function activityAfterRide(state: GameState, data: GameData, worker: Worker): WorkerActivity {
  if (worker.activity.kind !== 'ridingTrain') {
    return { kind: 'idle' };
  }
  const journey = worker.activity.journey;
  const nextLegIndex = journey.currentLegIndex + 1;
  if (nextLegIndex < journey.legs.length) {
    const nextJourney: Journey = { ...journey, currentLegIndex: nextLegIndex };
    return { kind: 'walking', journey: nextJourney, distanceAlongLegTiles: 0 };
  }
  return arrivalAtDestination(state, data, worker, journey);
}

/** The ride ended the journey: the worker arrives, standing at the destination like any arrival. */
function arrivalAtDestination(state: GameState, data: GameData, worker: Worker, journey: Journey): WorkerActivity {
  const destination = state.buildings[journey.destinationBuildingId];
  const isStillWanted = journey.purpose === 'toHome' || worker.workplaceId === journey.destinationBuildingId;
  if (destination === undefined || !isStillWanted) {
    return { kind: 'idle' };
  }
  worker.position = { column: destination.tile.column, row: destination.tile.row };
  if (journey.purpose === 'toWork') {
    return { kind: 'atWork', shiftSecondsRemaining: data.workers.shiftLengthSeconds };
  }
  return { kind: 'atHome', restSecondsRemaining: data.workers.restLengthSeconds };
}
