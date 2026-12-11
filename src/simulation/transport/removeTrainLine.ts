// The removeTrainLine command: removes a train line, its track segments and
// its train.
//
// Rules:
// - Cargo aboard is not thrown away: like a demolished building's goods, it
//   goes into the island's storehouses, and whatever does not fit is lost.
// - Passengers are set down safely at the line's stop nearest the train and
//   left idle there, so the commuting system sends them home.
// - Workers waiting for this line, or walking towards a ride on it, are set
//   idle where they stand for the same reason.

import type { GameData, ResourceAmounts } from '../../game-data';
import { type CommandResult, type RemoveTrainLineCommand, refused, succeeded } from '../commands/commandTypes';
import { storeOnIsland } from '../economy/islandStorage';
import { amountOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import type { Worker } from '../population/workerState';
import { stopDistancesAlongRoute } from './trainRoute';
import type { TrainLine } from './transportState';

export function removeTrainLine(state: GameState, data: GameData, command: RemoveTrainLineCommand): CommandResult {
  const line = state.trainLines[command.trainLineId];
  if (line === undefined) {
    return refused('trainLineNotFound');
  }
  returnCargoToIsland(state, data, line);
  setPassengersDownAtNearestStop(state, line);
  idleWorkersPlanningToRide(state, line);
  for (const segmentId of line.trackSegmentIds) {
    delete state.trackSegments[segmentId];
  }
  delete state.trainLines[line.id];
  return succeeded();
}

function returnCargoToIsland(state: GameState, data: GameData, line: TrainLine): void {
  const islandId = state.buildings[line.stopStationIds[0] ?? '']?.islandId;
  if (islandId === undefined) {
    return;
  }
  const cargo: ResourceAmounts = {};
  for (const load of line.train.cargo) {
    cargo[load.resource] = amountOf(cargo, load.resource) + load.amount;
  }
  storeOnIsland(state, data, islandId, cargo);
}

function setPassengersDownAtNearestStop(state: GameState, line: TrainLine): void {
  const station = state.buildings[nearestStopStationId(state, line)];
  for (const workerId of line.train.passengerWorkerIds) {
    const worker = state.workers[workerId];
    if (worker !== undefined && station !== undefined) {
      worker.position = { column: station.tile.column, row: station.tile.row };
      worker.activity = { kind: 'idle' };
    }
  }
}

function nearestStopStationId(state: GameState, line: TrainLine): string {
  const trainDistance = line.train.distanceAlongRouteTiles;
  const stopDistances = stopDistancesAlongRoute(state, line);
  let nearestIndex = 0;
  stopDistances.forEach((stopDistance, stopIndex) => {
    const nearestSoFar = stopDistances[nearestIndex] ?? stopDistance;
    if (Math.abs(stopDistance - trainDistance) < Math.abs(nearestSoFar - trainDistance)) {
      nearestIndex = stopIndex;
    }
  });
  return line.stopStationIds[nearestIndex] ?? '';
}

function idleWorkersPlanningToRide(state: GameState, line: TrainLine): void {
  for (const worker of Object.values(state.workers)) {
    if (plansToRideLine(worker, line)) {
      worker.activity = { kind: 'idle' };
    }
  }
}

function plansToRideLine(worker: Worker, line: TrainLine): boolean {
  const activity = worker.activity;
  if (activity.kind !== 'walking' && activity.kind !== 'waitingForTrain') {
    return false;
  }
  const legsStillAhead = activity.journey.legs.slice(activity.journey.currentLegIndex);
  return legsStillAhead.some((leg) => leg.kind === 'ride' && leg.trainLineId === line.id);
}
