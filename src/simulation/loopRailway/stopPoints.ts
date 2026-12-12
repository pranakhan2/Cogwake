// Where a train stops for a station: with its front at the platform's
// centre, or drawn up a little further while the platform is still under
// the train if that clears its tail off a junction behind, so a train at a
// station blocks a junction only where the platform sits too close between
// junctions for it not to. Known only once the train holds the track to
// that point.

import { tileKey } from '../railway/tileSteps';
import type { LoopStationId, LoopTrain } from './loopRailwayState';
import { loopTrainLengthTiles } from './loopTrainPhysics';
import type { MovementContext } from './movementContext';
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
  // The trail behind the front, oldest first, then the tile the front is heading into and the track held ahead.
  const path = [...train.trail.tiles].reverse().concat(train.reservedTiles);
  const frontAt = train.trail.tiles.length - 1;
  const touchedCount = Math.floor(loopTrainLengthTiles(train, context.settings) + 0.5) + 1;
  const stationAt = path.findIndex((tile, index) => index > frontAt - touchedCount && tileKey(tile) === tileKey(station.tile));
  if (stationAt === -1) {
    return null;
  }
  const network = context.tables.network;
  const isJunctionTile = (tile: (typeof path)[number] | undefined) => tile !== undefined && isJunction(network, network.indexByKey.get(tileKey(tile)) ?? -1);
  const firstStop = Math.max(stationAt, frontAt);
  const lastStop = Math.min(stationAt + touchedCount - 1, path.length - 1);
  let stopAt = firstStop;
  for (let candidate = firstStop; candidate <= lastStop; candidate += 1) {
    if (!path.slice(Math.max(0, candidate - touchedCount + 1), candidate + 1).some(isJunctionTile)) {
      stopAt = candidate;
      break;
    }
  }
  return 1 - train.trail.frontProgressTiles + stopAt - frontAt;
}
