// Passengers: the hand-over between the commuting system and the trains.
//
// A worker whose journey reaches a ride leg stands at the boarding station
// ('waitingForTrain') and is put on its platform as a passenger for the
// alighting station; the railway sends a train for them, as it does for
// goods (docs/LOOP_RAILWAY.md). When a train takes them aboard they ride
// ('ridingTrain') and move with it. At the alighting station they get off,
// stand on the platform and their journey moves on to its next leg. A
// worker set down anywhere else (their station was removed while they
// rode) is left idle there, and the commuting system sends them home.

import type { GameData } from '../../game-data';
import type { WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import { addWaitingPassengers, loopTrainCarPlacements, withdrawWaitingPassenger, type LoopRailway, type LoopStationId, type LoopTrain } from '../loopRailway';
import { arrive, becomeIdle, isDestinationStillWanted } from '../population/journeyProgress';
import type { JourneyLeg, Worker } from '../population/workerState';
import type { WorldPosition } from '../world/worldState';

type RideLeg = Extract<JourneyLeg, { kind: 'ride' }>;

/** Puts the worker on the boarding station's platform, bound for the alighting station. */
export function waitOnPlatform(state: GameState, worker: Worker, leg: RideLeg): void {
  const station = state.railways[leg.islandId]?.stations[leg.boardingStationId];
  if (station !== undefined) {
    addWaitingPassengers(station, leg.alightingStationId, [worker.id], 1, state.tick);
  }
}

/**
 * Takes off the platforms every worker no longer waiting there (they gave
 * up, changed jobs or left the island meanwhile), so no train comes for them.
 */
export function clearStalePassengers(state: GameState, railway: LoopRailway): void {
  for (const station of Object.values(railway.stations)) {
    const stale = station.passengers
      .flatMap((group) => group.workerIds)
      .filter((workerId) => {
        const worker = state.workers[workerId];
        return worker === undefined || worker.activity.kind !== 'waitingForTrain' || currentRideLeg(worker)?.boardingStationId !== station.id;
      });
    stale.forEach((workerId) => withdrawWaitingPassenger(station, workerId));
  }
}

/** Workers a train took aboard start riding. */
export function boardPassengers(state: GameState, workerIds: readonly WorkerId[]): void {
  for (const workerId of workerIds) {
    const worker = state.workers[workerId];
    if (worker?.activity.kind === 'waitingForTrain') {
      worker.activity = { kind: 'ridingTrain', journey: worker.activity.journey };
    }
  }
}

/** Workers set down at a station: those riding there carry on, anyone else is left idle there. Returns how many rode here. */
export function setDownPassengers(state: GameState, data: GameData, railway: LoopRailway, stationId: LoopStationId, workerIds: readonly WorkerId[]): number {
  const station = railway.stations[stationId];
  let arrivedHere = 0;
  for (const workerId of workerIds) {
    const worker = state.workers[workerId];
    if (worker?.activity.kind !== 'ridingTrain') {
      continue;
    }
    if (station !== undefined) {
      worker.position = { column: station.tile.column, row: station.tile.row };
    }
    if (currentRideLeg(worker)?.alightingStationId === stationId) {
      arrivedHere += 1;
      carryOnFromRide(state, data, worker);
    } else {
      becomeIdle(worker);
    }
  }
  return arrivedHere;
}

/** Passengers are drawn inside their train, so they share its locomotive's position. */
export function carryPassengersWithTrains(state: GameState, data: GameData, railway: LoopRailway): void {
  for (const train of Object.values(railway.trains)) {
    if (train.passengers.length === 0) {
      continue;
    }
    const position = loopTrainCarPlacements(railway, train, data.railway)[0]?.position;
    if (position !== undefined) {
      train.passengers.forEach((group) => moveWorkersTo(state, group.workerIds, position));
    }
  }
}

/** Sets every passenger down idle where the train is, when it is taken off the railway. */
export function setDownAllPassengers(state: GameState, train: LoopTrain, position: WorldPosition | null): void {
  for (const group of train.passengers) {
    for (const workerId of group.workerIds) {
      const worker = state.workers[workerId];
      if (worker !== undefined) {
        if (position !== null) {
          worker.position = { column: Math.round(position.column), row: Math.round(position.row) };
        }
        becomeIdle(worker);
      }
    }
  }
  train.passengers = [];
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

function moveWorkersTo(state: GameState, workerIds: readonly WorkerId[], position: WorldPosition): void {
  for (const workerId of workerIds) {
    const worker = state.workers[workerId];
    if (worker !== undefined) {
      worker.position = { column: position.column, row: position.row };
    }
  }
}

function carryOnFromRide(state: GameState, data: GameData, worker: Worker): void {
  if (worker.activity.kind !== 'ridingTrain') {
    becomeIdle(worker);
    return;
  }
  const journey = worker.activity.journey;
  if (!isDestinationStillWanted(state, worker, journey)) {
    becomeIdle(worker);
    return;
  }
  journey.currentLegIndex += 1;
  if (journey.currentLegIndex < journey.legs.length) {
    worker.activity = { kind: 'walking', journey, secondsAlongLeg: 0 };
    return;
  }
  arrive(state, data, worker, journey);
}
