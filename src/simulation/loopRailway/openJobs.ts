// The work waiting for trains: goods and passengers on platforms that no
// train has yet promised to fetch. A train promises by putting a pickup in
// its round (see dispatcher), so two trains never chase the same load.
// Goods bound for "any station that wants them" are matched with the
// stations that want that good, nearest first, less what is already on its
// way there; what none wants goes to the nearest station taking goods for
// island storage.

import type { ResourceKind } from '../../game-data';
import { simulationConstants } from '../../game-data/simulationConstants';
import type { LoopRailway, LoopStation, LoopStationId } from './loopRailwayState';
import { platformLotKey } from './loopStations';
import { secondsBetweenStations, type RouteTables } from './routeTables';

export interface OpenJob {
  readonly kind: 'goods' | 'passengers';
  readonly resource: ResourceKind | null;
  readonly fromStationId: LoopStationId;
  readonly toStationId: LoopStationId;
  /** The platform lot (goods) or passenger group (keyed by destination) it comes from. */
  readonly lotKey: string;
  readonly amount: number;
  readonly waitingSeconds: number;
}

export function passengerLotKey(toStationId: LoopStationId): string {
  return `passengers>${toStationId}`;
}

/** Units promised by trains' rounds, per station and lot (key "station|lot"). */
function promisedPickups(railway: LoopRailway): Map<string, number> {
  const promised = new Map<string, number>();
  for (const train of Object.values(railway.trains)) {
    for (const call of train.plan) {
      for (const load of call.pickUps) {
        const key = `${call.stationId}|${load.lotKey}`;
        promised.set(key, (promised.get(key) ?? 0) + load.amount);
      }
    }
  }
  return promised;
}

/** Goods already aboard or promised for each station (key "station|resource"), so wants are not served twice. */
function goodsOnTheirWay(railway: LoopRailway): Map<string, number> {
  const coming = new Map<string, number>();
  const add = (stationId: LoopStationId | null, resource: ResourceKind | null, amount: number) => {
    if (stationId !== null && resource !== null) {
      coming.set(`${stationId}|${resource}`, (coming.get(`${stationId}|${resource}`) ?? 0) + amount);
    }
  };
  for (const train of Object.values(railway.trains)) {
    train.goods.forEach((load) => add(load.toStationId, load.resource, load.amount));
    train.plan.forEach((call) => call.pickUps.forEach((load) => add(load.toStationId, load.resource, load.amount)));
  }
  return coming;
}

export function openJobs(railway: LoopRailway, tables: RouteTables, tick: number): OpenJob[] {
  const promised = promisedPickups(railway);
  const coming = goodsOnTheirWay(railway);
  const stations = Object.values(railway.stations).sort((first, second) => first.id.localeCompare(second.id));
  const jobs: OpenJob[] = [];
  for (const station of stations) {
    const waitingSeconds = (sinceTick: number) => Math.max(0, tick - sinceTick) / simulationConstants.ticksPerSecond;
    for (const lot of station.goods) {
      const lotKey = platformLotKey(lot.resource, lot.destination);
      const unpromised = lot.amount - (promised.get(`${station.id}|${lotKey}`) ?? 0);
      if (unpromised <= 0) {
        continue;
      }
      const base = { kind: 'goods' as const, resource: lot.resource, fromStationId: station.id, lotKey, waitingSeconds: waitingSeconds(lot.waitingSinceTick) };
      if (lot.destination.kind === 'station') {
        if (railway.stations[lot.destination.stationId] !== undefined && lot.destination.stationId !== station.id) {
          jobs.push({ ...base, toStationId: lot.destination.stationId, amount: unpromised });
        }
        continue;
      }
      for (const share of sharesForWantingStations(stations, station, lot.resource, unpromised, coming, tables)) {
        jobs.push({ ...base, ...share });
      }
    }
    for (const group of station.passengers) {
      const lotKey = passengerLotKey(group.destinationStationId);
      const unpromised = group.count - (promised.get(`${station.id}|${lotKey}`) ?? 0);
      if (unpromised > 0 && railway.stations[group.destinationStationId] !== undefined) {
        jobs.push({ kind: 'passengers', resource: null, fromStationId: station.id, toStationId: group.destinationStationId, lotKey, amount: unpromised, waitingSeconds: waitingSeconds(group.waitingSinceTick) });
      }
    }
  }
  return jobs;
}

/**
 * Splits goods for any wanting station among the stations that want them,
 * nearest first; what no station wants goes to the nearest that takes goods
 * for storage. Takes note of what it gives.
 */
function sharesForWantingStations(
  stations: readonly LoopStation[],
  from: LoopStation,
  resource: ResourceKind,
  amount: number,
  coming: Map<string, number>,
  tables: RouteTables,
): { toStationId: LoopStationId; amount: number }[] {
  const others = stations
    .filter((station) => station.id !== from.id)
    .map((station) => ({ station, seconds: secondsBetweenStations(tables, from.id, station.id) }))
    .filter((entry) => Number.isFinite(entry.seconds))
    .sort((first, second) => first.seconds - second.seconds);
  const comingTo = (station: LoopStation) => coming.get(`${station.id}|${resource}`) ?? 0;
  const wantedAt = (station: LoopStation) => (station.wants[resource] ?? 0) - comingTo(station);
  // Goods on their way count against the wants first, and only what is beyond them against the room for storage.
  const storageRoomAt = (station: LoopStation) => (station.takesForStorage[resource] ?? 0) - Math.max(0, comingTo(station) - (station.wants[resource] ?? 0));
  const shares: { toStationId: LoopStationId; amount: number }[] = [];
  let left = amount;
  for (const stillTaken of [wantedAt, storageRoomAt]) {
    for (const { station } of others) {
      const share = Math.min(left, stillTaken(station));
      if (share > 0) {
        shares.push({ toStationId: station.id, amount: share });
        coming.set(`${station.id}|${resource}`, comingTo(station) + share);
        left -= share;
      }
    }
  }
  return shares;
}
