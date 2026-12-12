// Where a train stops for a station: with its front at the platform's
// centre, unless its tail would then still lie on a junction, in which case
// it draws up further until the tail is clear, so a train at a station never
// blocks a junction behind it. Known only once the train holds the track to
// that point.

import { tileKey } from '../railway/tileSteps';
import type { LoopStationId, LoopTrain } from './loopRailwayState';
import { loopTrainLengthTiles } from './loopTrainPhysics';
import type { MovementContext } from './movementContext';
import { isJunction } from './trackNetwork';

/** Tiles from the front to where it stops for the station; null if that point is not on the track it holds ahead. */
export function stopDistanceFor(context: MovementContext, train: LoopTrain, stationId: LoopStationId): number | null {
  const station = context.railway.stations[stationId];
  if (station === undefined) {
    return null;
  }
  const ahead = [train.trail.tiles[0], ...train.reservedTiles];
  const stationAt = ahead.findIndex((tile) => tile !== undefined && tileKey(tile) === tileKey(station.tile));
  if (stationAt === -1) {
    return null;
  }
  const network = context.tables.network;
  const behindFront = [...ahead].reverse().concat(train.trail.tiles.slice(1));
  const touchedCount = Math.floor(loopTrainLengthTiles(train, context.settings) + 0.5) + 1;
  for (let stopAt = stationAt; stopAt < ahead.length; stopAt += 1) {
    const fromStop = behindFront.slice(ahead.length - 1 - stopAt, ahead.length - 1 - stopAt + touchedCount);
    const onJunction = fromStop.some((tile) => tile !== undefined && isJunction(network, network.indexByKey.get(tileKey(tile)) ?? -1));
    if (!onJunction) {
      return 1 - train.trail.frontProgressTiles + stopAt;
    }
  }
  return null;
}
