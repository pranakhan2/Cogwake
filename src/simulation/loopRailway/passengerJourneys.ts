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
import { loopTrainCapacity } from './loopTrainPhysics';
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
  const answer = passengerJourneyBetween(railway, stationsNear(railway, from, reach), stationsNear(railway, to, reach), settings);
  return answer.found ? { found: true, journey: answer.journey } : answer;
}

/** A station a passenger could use at one end of a journey, and what getting there (or away) costs them. */
export interface StationChoice<Walk> {
  readonly station: LoopStation;
  /** Straight-line tiles, for the figures. */
  readonly distance: number;
  /** What it takes to walk between the station and that end of the journey, in seconds. */
  readonly walkSeconds: number;
  /** The walk itself, handed back with the answer (integration's timed path, say). */
  readonly walk: Walk;
}

export type PassengerJourneyChoice<Walk> =
  | { readonly found: true; readonly journey: PassengerJourney; readonly walkToStation: Walk; readonly walkFromStation: Walk }
  | { readonly found: false; readonly refusal: PassengerJourneyRefusal };

/**
 * The quickest way by train between two ends, given the stations a
 * passenger could walk to at each: walks, the expected wait and the ride
 * added up.
 */
export function passengerJourneyBetween<Walk>(
  railway: LoopRailway,
  starts: readonly StationChoice<Walk>[],
  ends: readonly StationChoice<Walk>[],
  settings: LoopRailwaySettings,
): PassengerJourneyChoice<Walk> {
  if (starts.length === 0) {
    return { found: false, refusal: 'noStationNearStart' };
  }
  if (ends.length === 0) {
    return { found: false, refusal: 'noStationNearDestination' };
  }
  const trains = Object.values(railway.trains).filter((train) => loopTrainCapacity(train, settings).seats > 0);
  if (trains.length === 0) {
    return { found: false, refusal: 'noTrains' };
  }
  const tables = routeTablesOf(railway, settings);
  let best: { journey: PassengerJourney; walkToStation: Walk; walkFromStation: Walk; totalSeconds: number } | null = null;
  for (const start of starts) {
    const expectedWaitSeconds = soonestTrainSeconds(trains, start.station.id, tables, settings);
    for (const end of ends) {
      if (start.station.id === end.station.id) {
        continue;
      }
      const rideSeconds = secondsBetweenStations(tables, start.station.id, end.station.id);
      const totalSeconds = start.walkSeconds + expectedWaitSeconds + rideSeconds + end.walkSeconds;
      if (Number.isFinite(totalSeconds) && (best === null || totalSeconds < best.totalSeconds)) {
        const journey = { boardAtStationId: start.station.id, alightAtStationId: end.station.id, walkToStationTiles: start.distance, walkFromStationTiles: end.distance, expectedWaitSeconds, rideSeconds };
        best = { journey, walkToStation: start.walk, walkFromStation: end.walk, totalSeconds };
      }
    }
  }
  return best === null ? { found: false, refusal: 'sameStation' } : { found: true, journey: best.journey, walkToStation: best.walkToStation, walkFromStation: best.walkFromStation };
}

/** Stations within reach of the tile, nearest first (then by id); the walk is reckoned in straight-line tiles. */
function stationsNear(railway: LoopRailway, tile: TileCoordinate, reach: number): StationChoice<null>[] {
  return Object.values(railway.stations)
    .map((station) => {
      const distance = Math.hypot(station.tile.column - tile.column, station.tile.row - tile.row);
      return { station, distance, walkSeconds: 0, walk: null };
    })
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
