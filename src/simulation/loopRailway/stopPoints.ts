// Where a train stops for a station: with its front at the platform's
// centre, or drawn up a little further while the platform is still under
// the train if that clears its tail off a junction behind. Stations go only
// where a stretch of plain track is long enough for the longest train
// (loopStations), so a train at a platform never stands across a junction.
// Known once the platform is on the track the train holds or stands on; the
// stop may lie a little beyond that, on the plain track that follows.

import { tileKey } from '../railway/tileSteps';
import type { LoopStationId, LoopTrain } from './loopRailwayState';
import { loopTrainLengthTiles } from './loopTrainPhysics';
import type { MovementContext } from './movementContext';
import { tilesTouchedStanding } from './plainStretches';
import { isJunction } from './trackNetwork';

/**
 * Tiles from the front to where it stops for the station; null if the
 * platform is not on the track it holds ahead or under it.
 */
export function stopDistanceFor(context: MovementContext, train: LoopTrain, stationId: LoopStationId): number | null {
  const station = context.railway.stations[stationId];
  if (station === undefined) {
    return null;
  }
  const network = context.tables.network;
  // The trail behind the front, oldest first, then the tile the front is heading into and the track held ahead.
  const path = [...train.trail.tiles].reverse().concat(train.reservedTiles).map((tile) => network.indexByKey.get(tileKey(tile)) ?? -1);
  const frontAt = train.trail.tiles.length - 1;
  const touchedCount = tilesTouchedStanding(loopTrainLengthTiles(train, context.settings));
  const stationIndex = network.indexByKey.get(tileKey(station.tile));
  const stationAt = path.findIndex((index, at) => at > frontAt - touchedCount && index === stationIndex);
  if (stationAt === -1) {
    return null;
  }
  extendAlongPlainTrack(context, path, stationAt + touchedCount);
  const isJunctionAt = (index: number) => index === -1 || isJunction(network, index);
  const firstStop = Math.max(stationAt, frontAt);
  const lastStop = Math.min(stationAt + touchedCount - 1, path.length - 1);
  let stopAt = firstStop;
  for (let candidate = firstStop; candidate <= lastStop; candidate += 1) {
    if (!path.slice(Math.max(0, candidate - touchedCount + 1), candidate + 1).some(isJunctionAt)) {
      stopAt = candidate;
      break;
    }
  }
  return 1 - train.trail.frontProgressTiles + stopAt - frontAt;
}

/** Adds the plain tiles that follow the path's end (each has one way on) until it is `length` long or meets a junction. */
function extendAlongPlainTrack(context: MovementContext, path: number[], length: number): void {
  const network = context.tables.network;
  while (path.length < length) {
    const last = path[path.length - 1] ?? -1;
    const next = last === -1 || isJunction(network, last) ? undefined : network.exits[last]?.[0];
    if (next === undefined || isJunction(network, next)) {
      return;
    }
    path.push(next);
  }
}
