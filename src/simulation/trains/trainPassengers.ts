// Passengers: the hand-over between the commuting system and the trains.
//
// The commuting system leaves a worker 'waitingForTrain' at the boarding
// station of their journey's current ride leg. While a train that calls at
// their alighting station stands at the boarding station, the worker boards
// ('ridingTrain'), up to the train's passenger capacity, and rides with it,
// however far round the railway that takes. At the alighting station the
// worker gets off, stands on the platform and the journey moves on to its
// next leg, which they start walking. A ride leg that ends the journey ends
// with the worker arriving: at work for a shift, or at home to rest. If the
// destination has gone meanwhile the worker is left idle there instead, and
// the commuting system sends them home.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { arrive, becomeIdle, isDestinationStillWanted } from '../population/journeyProgress';
import type { JourneyLeg, Worker } from '../population/workerState';
import { passengerCapacityOf, recordPassengersSetDown } from '../railway/cargoInterface';
import type { Railway, RailwayStation, RailwayStationId, Train } from '../railway/railwayState';
import type { WorldPosition } from '../world/worldState';
import { trainCallsAt } from './trainService';

type RideLeg = Extract<JourneyLeg, { kind: 'ride' }>;

/** Sets down every passenger riding to this station (or whose station has gone) and returns how many rode here. */
export function setDownPassengersAt(state: GameState, data: GameData, railway: Railway, train: Train, station: RailwayStation): number {
  const staying: string[] = [];
  let arrivedHere = 0;
  for (const workerId of train.passengerWorkerIds) {
    const worker = state.workers[workerId];
    if (worker === undefined) {
      continue;
    }
    const leg = currentRideLeg(worker);
    const ridesOn = leg !== null && leg.alightingStationId !== station.id && railway.stations[leg.alightingStationId] !== undefined;
    if (ridesOn) {
      staying.push(workerId);
      continue;
    }
    worker.position = { column: station.tile.column, row: station.tile.row };
    if (leg?.alightingStationId === station.id) {
      arrivedHere += 1;
      carryOnFromRide(state, data, worker);
    } else {
      // Their station was removed while they rode: off here, and the commuting system sends them home.
      becomeIdle(worker);
    }
  }
  train.passengerWorkerIds = staying;
  if (arrivedHere > 0) {
    recordPassengersSetDown(railway, arrivedHere);
    state.statistics.passengersCarriedByTrain += arrivedHere;
    if (railway.mainLine.isLoop) {
      state.statistics.trainDeliveriesAroundLoops += arrivedHere;
    }
  }
  return arrivedHere;
}

/** Workers waiting here for a station the train will call at board, up to its capacity. */
export function boardWaitingPassengers(
  state: GameState,
  data: GameData,
  railway: Railway,
  train: Train,
  stationId: RailwayStationId,
  stationsAheadOf: () => readonly RailwayStationId[],
): void {
  const capacity = passengerCapacityOf(train, data.railway);
  for (const worker of Object.values(state.workers)) {
    if (train.passengerWorkerIds.length >= capacity) {
      return;
    }
    const leg = worker.activity.kind === 'waitingForTrain' ? currentRideLeg(worker) : null;
    const isWaitingHere = leg !== null && leg.islandId === railway.islandId && leg.boardingStationId === stationId;
    if (!isWaitingHere || worker.activity.kind !== 'waitingForTrain') {
      continue;
    }
    if (trainCallsAt(railway, train, leg.alightingStationId) && stationsAheadOf().includes(leg.alightingStationId)) {
      worker.activity = { kind: 'ridingTrain', journey: worker.activity.journey };
      train.passengerWorkerIds.push(worker.id);
    }
  }
}

/** Passengers are drawn inside the train, so they share its position. */
export function carryPassengersWith(state: GameState, train: Train, position: WorldPosition): void {
  for (const workerId of train.passengerWorkerIds) {
    const worker = state.workers[workerId];
    if (worker !== undefined) {
      worker.position = { column: position.column, row: position.row };
    }
  }
}

/** Sets passengers down idle where the train is, when it is taken off the railway. */
export function setDownAllPassengers(state: GameState, train: Train, position: WorldPosition): void {
  for (const workerId of train.passengerWorkerIds) {
    const worker = state.workers[workerId];
    if (worker !== undefined) {
      worker.position = { column: Math.round(position.column), row: Math.round(position.row) };
      becomeIdle(worker);
    }
  }
  train.passengerWorkerIds = [];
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

function carryOnFromRide(state: GameState, data: GameData, worker: Worker): void {
  if (worker.activity.kind !== 'ridingTrain' || currentRideLeg(worker) === null) {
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
