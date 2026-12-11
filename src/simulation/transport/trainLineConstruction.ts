// Building train lines out of routed track: a new line with its own train,
// or an existing line extended by one stop at either end.

import type { GameData } from '../../game-data';
import type { BuildingId } from '../entityIds';
import { issueEntityId } from '../entityIds';
import type { GameState } from '../GameState';
import type { TileCoordinate } from '../world/worldState';
import { pathLengthTiles } from './gentlestPathSearch';
import { placementAlongPath, trainRouteTiles } from './trainRoute';
import type { TrackSegment, Train, TrainLine } from './transportState';

/** Creates a two-stop line over `routeTiles` with its train stopped at the first stop, ready to depart. */
export function createTrainLine(
  state: GameState,
  data: GameData,
  fromStationId: BuildingId,
  toStationId: BuildingId,
  routeTiles: readonly TileCoordinate[],
): TrainLine {
  const lineId = issueEntityId(state, 'trainLine');
  const segment = addTrackSegment(state, lineId, fromStationId, toStationId, routeTiles);
  const line: TrainLine = {
    id: lineId,
    stopStationIds: [fromStationId, toStationId],
    trackSegmentIds: [segment.id],
    train: createTrainAtFirstStop(data, fromStationId, routeTiles),
  };
  state.trainLines[lineId] = line;
  return line;
}

/** Adds `newStationId` after the last stop; `routeTiles` runs from the last stop to the new station. */
export function extendLineAtLastStop(
  state: GameState,
  line: TrainLine,
  newStationId: BuildingId,
  routeTiles: readonly TileCoordinate[],
): void {
  const lastStationId = line.stopStationIds[line.stopStationIds.length - 1] ?? newStationId;
  const segment = addTrackSegment(state, line.id, lastStationId, newStationId, routeTiles);
  line.stopStationIds.push(newStationId);
  line.trackSegmentIds.push(segment.id);
}

/**
 * Adds `newStationId` before the first stop; `routeTiles` runs from the first
 * stop to the new station. Distances are measured from the first stop, so the
 * train's distance grows by the new segment's length: it stays where it is.
 */
export function extendLineAtFirstStop(
  state: GameState,
  line: TrainLine,
  newStationId: BuildingId,
  routeTiles: readonly TileCoordinate[],
): void {
  const firstStationId = line.stopStationIds[0] ?? newStationId;
  const tilesFromNewStation = [...routeTiles].reverse();
  const segment = addTrackSegment(state, line.id, newStationId, firstStationId, tilesFromNewStation);
  line.stopStationIds.unshift(newStationId);
  line.trackSegmentIds.unshift(segment.id);
  line.train.distanceAlongRouteTiles += pathLengthTiles(tilesFromNewStation);
  line.train.position = placementAlongPath(trainRouteTiles(state, line), line.train.distanceAlongRouteTiles).position;
}

function addTrackSegment(
  state: GameState,
  trainLineId: string,
  fromStationId: BuildingId,
  toStationId: BuildingId,
  tiles: readonly TileCoordinate[],
): TrackSegment {
  const segment: TrackSegment = {
    id: issueEntityId(state, 'trackSegment'),
    trainLineId,
    fromStationId,
    toStationId,
    tiles: tiles.map((tile) => ({ column: tile.column, row: tile.row })),
  };
  state.trackSegments[segment.id] = segment;
  return segment;
}

function createTrainAtFirstStop(
  data: GameData,
  firstStationId: BuildingId,
  routeTiles: readonly TileCoordinate[],
): Train {
  const firstTile = routeTiles[0] ?? { column: 0, row: 0 };
  const position = { column: firstTile.column, row: firstTile.row };
  return {
    distanceAlongRouteTiles: 0,
    travelDirection: 'towardsLastStop',
    stoppedAt: { stationId: firstStationId, secondsUntilDeparture: data.vehicles.train.stopDurationSeconds },
    cargo: [],
    passengerWorkerIds: [],
    position,
    previousPosition: position,
  };
}
