// The connectStations command: the player dragged from one station to another.
//
// Rules (GAME_DESIGN section 13): dragging from the first or last stop of a
// line to a station on no line extends that line; any other drag creates a
// new line with its own train, stopped at the first stop. Both stations must
// stand on the same island, and no line may already serve both. Track is
// routed automatically (see trackRouting for where it may run). A station
// still under construction cannot be connected until it is built. If the drag
// starts at an end stop of several lines, the oldest of them is extended.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isUnderConstruction } from '../economy/constructionSites';
import {
  type CommandResult,
  type ConnectStationsCommand,
  type Refusal,
  refusedWith,
  succeeded,
} from '../commands/commandTypes';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import { routeTrackBetween } from './trackRouting';
import { createTrainLine, extendLineAtFirstStop, extendLineAtLastStop } from './trainLineConstruction';
import { trainLinesStoppingAt } from './transportQueries';
import type { TrainLine } from './transportState';

export function connectStations(state: GameState, data: GameData, command: ConnectStationsCommand): CommandResult {
  const refusal = findConnectionRefusal(state, command);
  if (refusal !== null) {
    return refusedWith(refusal);
  }
  const routeTiles = routeTrackBetween(state, command.fromStationId, command.toStationId);
  if (routeTiles === null) {
    return refusedWith({ reason: 'noTrackRoute' });
  }
  const lineToExtend = lineExtendedByDrag(state, command.fromStationId, command.toStationId);
  if (lineToExtend === null) {
    const line = createTrainLine(state, data, command.fromStationId, command.toStationId, routeTiles);
    return succeeded(line.id);
  }
  if (lineToExtend.stopStationIds[0] === command.fromStationId) {
    extendLineAtFirstStop(state, lineToExtend, command.toStationId, routeTiles);
  } else {
    extendLineAtLastStop(state, lineToExtend, command.toStationId, routeTiles);
  }
  return succeeded(lineToExtend.id);
}

function findConnectionRefusal(state: GameState, command: ConnectStationsCommand): Refusal | null {
  const fromStation = stationWithId(state, command.fromStationId);
  const toStation = stationWithId(state, command.toStationId);
  if (fromStation === null || toStation === null) {
    return { reason: 'notAStation' };
  }
  if (fromStation.id === toStation.id) {
    return { reason: 'sameStation' };
  }
  if (isUnderConstruction(fromStation) || isUnderConstruction(toStation)) {
    return { reason: 'stillUnderConstruction' };
  }
  if (fromStation.islandId !== toStation.islandId) {
    return { reason: 'stationsOnDifferentIslands' };
  }
  const aLineServesBoth = trainLinesStoppingAt(state, fromStation.id).some((line) =>
    line.stopStationIds.includes(toStation.id),
  );
  if (aLineServesBoth) {
    return { reason: 'stationAlreadyOnLine' };
  }
  return null;
}

function stationWithId(state: GameState, buildingId: BuildingId): Building | null {
  const building = state.buildings[buildingId];
  return building?.kind === 'station' ? building : null;
}

/** The line this drag extends, or null if it creates a new line. */
function lineExtendedByDrag(state: GameState, fromStationId: BuildingId, toStationId: BuildingId): TrainLine | null {
  if (trainLinesStoppingAt(state, toStationId).length > 0) {
    return null;
  }
  const linesEndingAtFrom = trainLinesStoppingAt(state, fromStationId).filter((line) => {
    const stops = line.stopStationIds;
    return stops[0] === fromStationId || stops[stops.length - 1] === fromStationId;
  });
  return linesEndingAtFrom[0] ?? null;
}
