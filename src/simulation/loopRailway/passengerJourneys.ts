// Answering "I want to travel from tile A to tile B": which station to
// walk to, which to get off at, and roughly how long the wait and the ride
// are. Integration uses it to decide whether a worker takes the train (to
// work from near their cottage, say) or walks, and the interface to show
// the journey. The wait is an estimate: the soonest any train could reach
// the station after finishing the calls it already has.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailway, LoopStation, LoopStationId, LoopTrain } from './loopRailwayState';
import { planningPosition } from './dispatcher';
import { routeTablesOf, secondsBetweenStations, type RouteTables } from './routeTables';
import { roundSeconds } from './roundCosts';

export type PassengerJourneyRefusal =
  | 'noStationNearStart'
  | 'noStationNearDestination'
  | 'sameStation' // The nearest stations at both ends are one and the same: walking is quicker.
  | 'noTrains';

export interface PassengerJourney {
  readonly boardAtStationId: LoopStationId;
  readonly alightAtStationId: LoopStationId;
  /** Straight-line tiles walked to the first station and from the last. */
  readonly walkToStationTiles: number;
  readonly walkFromStationTiles: number;
  readonly expectedWaitSeconds: number;
  readonly rideSeconds: number;
}

export type PassengerJourneyAnswer =
  | { readonly found: true; readonly journey: PassengerJourney }
  | { readonly found: false; readonly refusal: PassengerJourneyRefusal };

export function passengerJourney(railway: LoopRailway, from: TileCoordinate, to: TileCoordinate, settings: LoopRailwaySettings): PassengerJourneyAnswer {
  const reach = settings.passengerTravel.stationReachTiles;
  const starts = stationsNear(railway, from, reach);
  const ends = stationsNear(railway, to, reach);
  if (starts.length === 0) {
    return { found: false, refusal: 'noStationNearStart' };
  }
  if (ends.length === 0) {
    return { found: false, refusal: 'noStationNearDestination' };
  }
  const trains = Object.values(railway.trains).filter((train) => train.wagons.some((wagon) => settings.track.wagons[wagon].passengerCapacity > 0));
  if (trains.length === 0) {
    return { found: false, refusal: 'noTrains' };
  }
  const tables = routeTablesOf(railway, settings);
  let best: PassengerJourney | null = null;
  for (const start of starts) {
    const expectedWaitSeconds = soonestTrainSeconds(trains, start.station.id, tables, settings);
    for (const end of ends) {
      if (start.station.id === end.station.id) {
        continue;
      }
      const rideSeconds = secondsBetweenStations(tables, start.station.id, end.station.id);
      const journey = { boardAtStationId: start.station.id, alightAtStationId: end.station.id, walkToStationTiles: start.distance, walkFromStationTiles: end.distance, expectedWaitSeconds, rideSeconds };
      if (Number.isFinite(rideSeconds + expectedWaitSeconds) && (best === null || totalSeconds(journey) < totalSeconds(best))) {
        best = journey;
      }
    }
  }
  return best === null ? { found: false, refusal: 'sameStation' } : { found: true, journey: best };
}

function totalSeconds(journey: PassengerJourney): number {
  return journey.expectedWaitSeconds + journey.rideSeconds;
}

/** Stations within reach of the tile, nearest first (then by id). */
function stationsNear(railway: LoopRailway, tile: TileCoordinate, reach: number): { station: LoopStation; distance: number }[] {
  return Object.values(railway.stations)
    .map((station) => ({ station, distance: Math.hypot(station.tile.column - tile.column, station.tile.row - tile.row) }))
    .filter((entry) => entry.distance <= reach)
    .sort((first, second) => first.distance - second.distance || first.station.id.localeCompare(second.station.id));
}

/** The soonest a passenger train could be at the station, after the calls it already has. */
function soonestTrainSeconds(trains: readonly LoopTrain[], stationId: LoopStationId, tables: RouteTables, settings: LoopRailwaySettings): number {
  let soonest = Number.POSITIVE_INFINITY;
  for (const train of trains) {
    const position = planningPosition(train, tables);
    if (position === null) {
      continue;
    }
    const busySeconds = train.activity.kind === 'atStation' ? train.activity.secondsLeft : 0;
    const seconds = busySeconds + roundSeconds([...train.plan, { stationId, pickUps: [], setDowns: [] }], tables, position, settings) - settings.trains.shortestStopSeconds;
    soonest = Math.min(soonest, seconds);
  }
  return soonest;
}
