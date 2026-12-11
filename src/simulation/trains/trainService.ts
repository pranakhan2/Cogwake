// Which trains call where: a train calls at every station it passes, except
// those the player told it to skip, and at stations on a branch only if it
// serves branches. Goods need a train with wagons for goods, passengers one
// with carriages (see cargoCapacityOf and passengerCapacityOf).

import type { RailwaySettings } from '../../game-data/railway';
import { cargoCapacityOf, passengerCapacityOf } from '../railway/cargoInterface';
import type { Railway, RailwayStationId, Train } from '../railway/railwayState';
import { sameTile } from '../railway/tileSteps';

export function isStationOnBranch(railway: Railway, stationId: RailwayStationId): boolean {
  const station = railway.stations[stationId];
  return (
    station !== undefined &&
    Object.values(railway.branches).some((branch) => branch.tiles.some((trackTile) => sameTile(trackTile.tile, station.tile)))
  );
}

export function trainCallsAt(railway: Railway, train: Train, stationId: RailwayStationId): boolean {
  if (railway.stations[stationId] === undefined || train.overrides.skippedStationIds.includes(stationId)) {
    return false;
  }
  return train.overrides.servesBranches || !isStationOnBranch(railway, stationId);
}

/** True if some train calls at the station, so goods left on its platform will be carried on. */
export function stationHasTrainService(railway: Railway, stationId: RailwayStationId): boolean {
  return Object.values(railway.trains).some((train) => trainCallsAt(railway, train, stationId));
}

/** Trains that carry passengers and call at both stations. */
export function passengerTrainsBetween(railway: Railway, firstStationId: RailwayStationId, secondStationId: RailwayStationId, settings: RailwaySettings): Train[] {
  return Object.values(railway.trains).filter(
    (train) =>
      passengerCapacityOf(train, settings) > 0 && trainCallsAt(railway, train, firstStationId) && trainCallsAt(railway, train, secondStationId),
  );
}

/** Trains that carry goods and call at both stations. */
export function goodsTrainsBetween(railway: Railway, firstStationId: RailwayStationId, secondStationId: RailwayStationId, settings: RailwaySettings): Train[] {
  return Object.values(railway.trains).filter(
    (train) => cargoCapacityOf(train, settings) > 0 && trainCallsAt(railway, train, firstStationId) && trainCallsAt(railway, train, secondStationId),
  );
}
