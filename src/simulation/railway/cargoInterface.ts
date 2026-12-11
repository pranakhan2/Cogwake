// What trains offer cargo and passenger handling, which integration will
// connect. Loading itself is not done here.
//
// Design note: how the automatic cargo rules plug in
// --------------------------------------------------
// The old rules in transport/stopService, trainLoading, trainUnloading and
// trainPassengers keep their meaning; only "the line" and "stops ahead" change.
// - Events replace the old train system's calls. After advanceRailway, for
//   each 'trainArrived': unloadCargoAt (loads whose destinationStationId is
//   this station), setDownPassengersAt, movePlatformGoodsIntoStorehouses and
//   stockHarboursForTheirShips, exactly as arriveAtStop does now. While a
//   train's activity is 'atStation': boardWaitingPassengers. For each
//   'trainDeparting': loadCargoAt.
// - "Stops ahead" becomes stationsAhead(railway, trainId) (railwayQueries):
//   the stations the train reaches over one full circuit, nearest first, with
//   the branches it would visit. Where trainLoading iterates stopIndicesAhead,
//   it iterates these station ids instead; on a loop every other station is
//   ahead. isStopAhead (used for boarding) becomes "the alighting station is
//   in stationsAhead before the train would come back here".
// - Capacity comes from the wagons (cargoCapacityOf, passengerCapacityOf),
//   which already honour the passenger-only and freight-only overrides.
// - The player's orders filter what the automatic rules pick, per station
//   (cargoOrdersAt): never load a 'mustNotLoad' resource there; load
//   'mustLoad' resources first, whether or not a consumer ahead asks for them,
//   addressed to the nearest station ahead with storehouse access; and do not
//   unload 'leaveAboard' resources there (they stay aboard for a later stop).
//   Skipped stations never produce events, so they need no special case.
// - Stations become RailwayStations on track rather than buildings. Their
//   platform storage and the catchment queries in stopService move to a
//   station record keyed by RailwayStationId (or a station building linked to
//   it), and hand carts later replace the catchment radius.
// - Workers' ride legs refer to a railway (island) and two station ids instead
//   of a train line; journeyPlanner prices a ride with travelBetweenStations.
// - Statistics: call recordCargoDelivered and recordPassengersSetDown from
//   unloading and setting down, so the railway panel can show goods and
//   passengers moved per minute.

import type { ResourceKind } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import type { Railway, RailwayStationId, StationCargoOrders, Train } from './railwayState';

export type { RailwayEvent } from './railwayEvents';

export function cargoCapacityOf(train: Train, settings: RailwaySettings): number {
  if (train.overrides.service === 'passengersOnly') {
    return 0;
  }
  return train.wagons.reduce((total, wagon) => total + settings.wagons[wagon].cargoCapacityUnits, 0);
}

export function passengerCapacityOf(train: Train, settings: RailwaySettings): number {
  if (train.overrides.service === 'freightOnly') {
    return 0;
  }
  return train.wagons.reduce((total, wagon) => total + settings.wagons[wagon].passengerCapacity, 0);
}

export function cargoAboardUnits(train: Train): number {
  return train.cargo.reduce((total, load) => total + load.amount, 0);
}

const noOrders: StationCargoOrders = { mustLoad: [], mustNotLoad: [], leaveAboard: [] };

/** The player's orders for this train at this station; none if they gave none. */
export function cargoOrdersAt(train: Train, stationId: RailwayStationId): StationCargoOrders {
  return train.overrides.stationCargoOrders[stationId] ?? noOrders;
}

export function mayLoadAt(train: Train, stationId: RailwayStationId, resource: ResourceKind): boolean {
  return !cargoOrdersAt(train, stationId).mustNotLoad.includes(resource);
}

export function mayUnloadAt(train: Train, stationId: RailwayStationId, resource: ResourceKind): boolean {
  return !cargoOrdersAt(train, stationId).leaveAboard.includes(resource);
}

export function recordCargoDelivered(railway: Railway, units: number): void {
  railway.tally.cargoUnitsDeliveredThisMinute += units;
}

export function recordPassengersSetDown(railway: Railway, passengers: number): void {
  railway.tally.passengersSetDownThisMinute += passengers;
}

/** Called by advanceRailway every tick: running time, the minute's counts, and how full the wagons run. */
export function recordTickInTally(railway: Railway, settings: RailwaySettings, seconds: number): void {
  const tally = railway.tally;
  tally.secondsRunning += seconds;
  tally.secondsIntoMinute += seconds;
  for (const train of Object.values(railway.trains)) {
    tally.cargoCapacityUnitSeconds += cargoCapacityOf(train, settings) * seconds;
    tally.cargoAboardUnitSeconds += cargoAboardUnits(train) * seconds;
  }
  if (tally.secondsIntoMinute >= 60 - 1e-9) {
    tally.cargoUnitsDeliveredLastMinute = tally.cargoUnitsDeliveredThisMinute;
    tally.passengersSetDownLastMinute = tally.passengersSetDownThisMinute;
    tally.cargoUnitsDeliveredThisMinute = 0;
    tally.passengersSetDownThisMinute = 0;
    tally.secondsIntoMinute -= 60;
  }
}
