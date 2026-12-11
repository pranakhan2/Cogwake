// Plays the train system's part in tests of commuting, so those tests do not
// depend on the real train system. It lays a line with straight track and,
// on request, boards and sets down workers exactly as the handover contract
// says the train system does (see population/journeyProgress).

import type { Building, GameState, TileCoordinate, TrainLine, Worker } from '../../src/simulation/GameState';

export function layLine(state: GameState, stations: readonly Building[]): TrainLine {
  const lineId = `trainLine-${state.nextEntityNumber}`;
  state.nextEntityNumber += 1;
  const trackSegmentIds: string[] = [];
  for (let index = 1; index < stations.length; index += 1) {
    const from = stations[index - 1];
    const to = stations[index];
    if (from === undefined || to === undefined) {
      continue;
    }
    const segmentId = `trackSegment-${state.nextEntityNumber}`;
    state.nextEntityNumber += 1;
    state.trackSegments[segmentId] = {
      id: segmentId,
      trainLineId: lineId,
      fromStationId: from.id,
      toStationId: to.id,
      tiles: edgeStepsBetween(from.tile, to.tile),
    };
    trackSegmentIds.push(segmentId);
  }
  const firstTile = stations[0]?.tile ?? { column: 0, row: 0 };
  const line: TrainLine = {
    id: lineId,
    stopStationIds: stations.map((station) => station.id),
    trackSegmentIds,
    train: {
      distanceAlongRouteTiles: 0,
      travelDirection: 'towardsLastStop',
      stoppedAt: null,
      cargo: [],
      passengerWorkerIds: [],
      position: firstTile,
      previousPosition: firstTile,
    },
  };
  state.trainLines[lineId] = line;
  return line;
}

/** Along the row first, then along the column: edge steps only, like real track. */
function edgeStepsBetween(from: TileCoordinate, to: TileCoordinate): TileCoordinate[] {
  const tiles: TileCoordinate[] = [{ ...from }];
  let column = from.column;
  let row = from.row;
  while (column !== to.column) {
    column += Math.sign(to.column - column);
    tiles.push({ column, row });
  }
  while (row !== to.row) {
    row += Math.sign(to.row - row);
    tiles.push({ column, row });
  }
  return tiles;
}

/** The train stands at `station`: workers waiting there for this line get on. */
export function boardWaitingWorkers(state: GameState, line: TrainLine, station: Building): Worker[] {
  const boarded: Worker[] = [];
  for (const worker of Object.values(state.workers)) {
    const activity = worker.activity;
    if (activity.kind !== 'waitingForTrain') {
      continue;
    }
    const leg = activity.journey.legs[activity.journey.currentLegIndex];
    if (leg?.kind === 'ride' && leg.trainLineId === line.id && leg.boardingStationId === station.id) {
      worker.activity = { kind: 'ridingTrain', journey: activity.journey };
      line.train.passengerWorkerIds.push(worker.id);
      boarded.push(worker);
    }
  }
  return boarded;
}

/** The train stands at `station`: passengers getting off here are handed back to commuting. */
export function setDownPassengers(state: GameState, line: TrainLine, station: Building): Worker[] {
  const setDown: Worker[] = [];
  for (const workerId of [...line.train.passengerWorkerIds]) {
    const worker = state.workers[workerId];
    if (worker === undefined || worker.activity.kind !== 'ridingTrain') {
      continue;
    }
    const journey = worker.activity.journey;
    const leg = journey.legs[journey.currentLegIndex];
    if (leg?.kind === 'ride' && leg.alightingStationId === station.id) {
      line.train.passengerWorkerIds = line.train.passengerWorkerIds.filter((id) => id !== workerId);
      worker.position = { column: station.tile.column, row: station.tile.row };
      journey.currentLegIndex += 1;
      worker.activity = { kind: 'walking', journey, distanceAlongLegTiles: 0 };
      setDown.push(worker);
    }
  }
  return setDown;
}

/** Takes the line off the map without touching any worker, to test how commuting copes. */
export function removeLineOnly(state: GameState, line: TrainLine): void {
  for (const segmentId of line.trackSegmentIds) {
    delete state.trackSegments[segmentId];
  }
  delete state.trainLines[line.id];
}
