// What trains and the dispatcher look up to find their way: for each
// station, the running time to it from every tile, worked out once and kept
// until the track or the stations change. A train choosing its way at a
// diverge takes the exit with the least time still to run to its next call;
// with nowhere to go it runs straight on. Kept waiting at a junction, it may
// take the other ways on too (trackReservation).

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { tileKey } from '../railway/tileSteps';
import type { LoopRailway, LoopStationId } from './loopRailwayState';
import { stepSecondsBetween, travelSeconds } from './networkTravel';
import { networkOf, type TrackNetwork } from './trackNetwork';

export interface RouteTables {
  readonly network: TrackNetwork;
  /** Seconds from every tile to each station's tile, by station id. */
  readonly secondsToStation: ReadonlyMap<LoopStationId, Float64Array>;
  /** The network index of each station's tile. */
  readonly stationIndex: ReadonlyMap<LoopStationId, number>;
}

const tablesCache = new WeakMap<LoopRailway, { readonly key: string; readonly tables: RouteTables }>();

export function routeTablesOf(railway: LoopRailway, settings: LoopRailwaySettings): RouteTables {
  const stations = Object.values(railway.stations).sort((first, second) => first.id.localeCompare(second.id));
  const key = `${railway.trackRevision}|${stations.map((station) => `${station.id}@${tileKey(station.tile)}`).join(';')}`;
  const cached = tablesCache.get(railway);
  if (cached !== undefined && cached.key === key) {
    return cached.tables;
  }
  const network = networkOf(railway);
  const secondsToStation = new Map<LoopStationId, Float64Array>();
  const stationIndex = new Map<LoopStationId, number>();
  for (const station of stations) {
    const index = network.indexByKey.get(tileKey(station.tile));
    if (index !== undefined) {
      stationIndex.set(station.id, index);
      secondsToStation.set(station.id, travelSeconds(network, index, 'backwards', settings));
    }
  }
  const tables = { network, secondsToStation, stationIndex };
  tablesCache.set(railway, { key, tables });
  return tables;
}

/** The tile to go to next from `from`, heading for the station (or straight on with none). */
export function nextTileTowards(tables: RouteTables, from: number, stationId: LoopStationId | null, settings: LoopRailwaySettings): number | null {
  return exitsByPreference(tables, from, stationId, settings)[0] ?? null;
}

/** The ways on from `from`, quickest to the station first (straight on first with none, or a tie). */
export function exitsByPreference(tables: RouteTables, from: number, stationId: LoopStationId | null, settings: LoopRailwaySettings): readonly number[] {
  const exits = tables.network.exits[from] ?? [];
  const toStation = stationId === null ? undefined : tables.secondsToStation.get(stationId);
  if (exits.length < 2 || toStation === undefined) {
    return exits;
  }
  const secondsVia = (exit: number) => stepSecondsBetween(tables.network, from, exit, settings) + (toStation[exit] ?? Number.POSITIVE_INFINITY);
  return [...exits].sort((first, second) => secondsVia(first) - secondsVia(second));
}

/** Running seconds from a tile to a station; Infinity if it cannot be reached. */
export function secondsFromTileToStation(tables: RouteTables, from: number, stationId: LoopStationId): number {
  return tables.secondsToStation.get(stationId)?.[from] ?? Number.POSITIVE_INFINITY;
}

/** Running seconds from one station to another (0 for the same station). */
export function secondsBetweenStations(tables: RouteTables, fromStationId: LoopStationId, toStationId: LoopStationId): number {
  const from = tables.stationIndex.get(fromStationId);
  return from === undefined ? Number.POSITIVE_INFINITY : secondsFromTileToStation(tables, from, toStationId);
}
