// Train system: moves each line's train along its route at the train's speed,
// shuttling from end to end and stopping at every stop for stopDurationSeconds.
//
// A train's call at a stop, in order:
// - On arrival: passengers bound here get off, cargo bound here is unloaded,
//   and at a stop with storehouse access the platform's goods are carried
//   into the storehouses and a harbour there is stocked for its ship (see
//   trainPassengers and trainUnloading). At an end stop the train's
//   travelDirection turns round at once, so while it stands at a stop
//   travelDirection is the way it will leave.
// - Every tick it stands there: workers waiting here for this line, and
//   heading the way it will leave, board.
// - On departure: cargo is loaded for the stops ahead (see trainLoading). The
//   train moves off on the next tick, so it never passes a stop without calling.
// Updates train.position (and riding passengers' positions) every tick.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import { loadCargoAt } from './trainLoading';
import { movePlatformGoodsIntoStorehouses, stockHarboursForTheirShips, unloadCargoAt } from './trainUnloading';
import { boardWaitingPassengers, carryPassengersWithTrain, setDownPassengersAt } from './trainPassengers';
import { placementAlongPath, stopDistancesAlongRoute, stopIndexOf, trainRouteTiles } from './trainRoute';
import type { TrainLine } from './transportState';

/** Absorbs floating-point error when counting down the seconds of a stop. */
const timeRoundingTolerance = 1e-9;

export function advanceTrains(state: GameState, data: GameData): void {
  for (const line of Object.values(state.trainLines)) {
    advanceTrain(state, data, line);
  }
}

function advanceTrain(state: GameState, data: GameData, line: TrainLine): void {
  if (line.train.stoppedAt !== null) {
    standAtStop(state, data, line);
  } else {
    travelTowardsNextStop(state, data, line);
  }
  line.train.position = placementAlongPath(trainRouteTiles(state, line), line.train.distanceAlongRouteTiles).position;
  carryPassengersWithTrain(state, line);
}

function standAtStop(state: GameState, data: GameData, line: TrainLine): void {
  const stoppedAt = line.train.stoppedAt;
  const station = stoppedAt === null ? undefined : state.buildings[stoppedAt.stationId];
  if (stoppedAt === null || station === undefined) {
    line.train.stoppedAt = null;
    return;
  }
  boardWaitingPassengers(state, data, line, station);
  stoppedAt.secondsUntilDeparture -= secondsPerTick(data);
  if (stoppedAt.secondsUntilDeparture <= timeRoundingTolerance) {
    loadCargoAt(state, data, line, stopIndexOf(line, station.id));
    line.train.stoppedAt = null;
  }
}

function travelTowardsNextStop(state: GameState, data: GameData, line: TrainLine): void {
  const train = line.train;
  const stopDistances = stopDistancesAlongRoute(state, line);
  const nextStopIndex = nextStopIndexFrom(stopDistances, train.distanceAlongRouteTiles, train.travelDirection);
  const nextStopDistance = stopDistances[nextStopIndex] ?? train.distanceAlongRouteTiles;
  const stepTiles = data.vehicles.train.speedTilesPerSecond * secondsPerTick(data);
  const remainingTiles = Math.abs(nextStopDistance - train.distanceAlongRouteTiles);
  if (stepTiles < remainingTiles) {
    train.distanceAlongRouteTiles += train.travelDirection === 'towardsLastStop' ? stepTiles : -stepTiles;
    return;
  }
  train.distanceAlongRouteTiles = nextStopDistance;
  arriveAtStop(state, data, line, nextStopIndex);
}

/** The first stop strictly beyond `distance` in the direction of travel, or the end stop if there is none. */
function nextStopIndexFrom(
  stopDistances: readonly number[],
  distance: number,
  direction: TrainLine['train']['travelDirection'],
): number {
  if (direction === 'towardsLastStop') {
    const index = stopDistances.findIndex((stopDistance) => stopDistance > distance);
    return index === -1 ? stopDistances.length - 1 : index;
  }
  const reversedIndex = [...stopDistances].reverse().findIndex((stopDistance) => stopDistance < distance);
  return reversedIndex === -1 ? 0 : stopDistances.length - 1 - reversedIndex;
}

function arriveAtStop(state: GameState, data: GameData, line: TrainLine, stopIndex: number): void {
  const train = line.train;
  const stationId = line.stopStationIds[stopIndex];
  const station: Building | undefined = stationId === undefined ? undefined : state.buildings[stationId];
  if (station === undefined) {
    return;
  }
  if (stopIndex === line.stopStationIds.length - 1) {
    train.travelDirection = 'towardsFirstStop';
  } else if (stopIndex === 0) {
    train.travelDirection = 'towardsLastStop';
  }
  train.stoppedAt = { stationId: station.id, secondsUntilDeparture: data.vehicles.train.stopDurationSeconds };
  setDownPassengersAt(state, data, line, station);
  unloadCargoAt(state, data, train, station);
  movePlatformGoodsIntoStorehouses(state, data, station);
  stockHarboursForTheirShips(state, data, station);
  boardWaitingPassengers(state, data, line, station);
}
