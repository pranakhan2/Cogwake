// Stations on the loop railway: platforms on plain straight track (not a
// curve, junction, bridge or level crossing). On track in service, on a stretch
// between junctions long enough for the longest train allowed to stand at
// the platform clear of them both, so a train calling there never blocks a
// junction (plainStretches). A station on dormant track is closed until
// the track wakes (and must have that room then, see waking). Each keeps
// what waits for a train: goods, each lot with where it should go (a named
// station, or any station that wants it), and passengers with where they
// are going; and what the buildings it serves still want. Integration fills
// these from the cargo and population systems; trains empty them.

import type { ResourceAmounts, ResourceKind } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { WorkerId } from '../entityIds';
import { copyTile, oppositeEdge, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { DormantTrackTile, GoodsDestination, IssueLoopRailwayId, LoopRailway, LoopStation, LoopStationId, PlatformGoods, WaitingPassengers } from './loopRailwayState';
import { stretchHoldsStation } from './plainStretches';
import { shapeOf, networkOf } from './trackNetwork';
import { wagonCountsOf } from './trainCapacity';

export type LoopStationRefusal =
  | 'noTrackHere'
  | 'needsStraightTrack'
  | 'notOnBridge'
  | 'notOnLevelCrossing'
  | 'alreadyAStation'
  | 'tooCloseToJunction'; // The longest train standing here would reach a junction; legalStationTiles shows where it fits.

export function findLoopStationRefusal(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings): LoopStationRefusal | null {
  const dormant = railway.dormantTrack[tileKey(tile)];
  if (dormant !== undefined) {
    return dormantStationRefusal(railway, dormant);
  }
  const network = networkOf(railway);
  const index = network.indexByKey.get(tileKey(tile));
  const trackTile = index === undefined ? undefined : network.tiles[index];
  if (index === undefined || trackTile === undefined) {
    return 'noTrackHere';
  }
  if (Object.values(railway.stations).some((station) => tileKey(station.tile) === tileKey(tile))) {
    return 'alreadyAStation';
  }
  if (trackTile.isBridge) {
    return 'notOnBridge';
  }
  if (trackTile.hasLevelCrossing) {
    return 'notOnLevelCrossing';
  }
  if (shapeOf(network, index) !== 'straight') {
    return 'needsStraightTrack';
  }
  return stretchHoldsStation(network, index, settings, wagonCountsOf(railway)) ? null : 'tooCloseToJunction';
}

function dormantStationRefusal(railway: LoopRailway, dormant: DormantTrackTile): LoopStationRefusal | null {
  const [first, second] = dormant.links;
  if (Object.values(railway.closedStations).some((station) => tileKey(station.tile) === tileKey(dormant.tile))) {
    return 'alreadyAStation';
  }
  if (dormant.isBridge) {
    return 'notOnBridge';
  }
  if (dormant.hasLevelCrossing) {
    return 'notOnLevelCrossing';
  }
  return first !== undefined && second === oppositeEdge(first) ? null : 'needsStraightTrack';
}

/** Every tile a station could go on now (on track in service, then dormant track), in map order, for the interface to highlight. */
export function legalStationTiles(railway: LoopRailway, settings: LoopRailwaySettings): TileCoordinate[] {
  const byMapOrder = (first: TileCoordinate, second: TileCoordinate) => first.row - second.row || first.column - second.column;
  const dormantTiles = Object.values(railway.dormantTrack).map((trackTile) => trackTile.tile).sort(byMapOrder);
  return [...networkOf(railway).tiles.map((trackTile) => trackTile.tile), ...dormantTiles].filter((tile) => findLoopStationRefusal(railway, tile, settings) === null);
}

/** True when a station on this tile would be closed: it stands on dormant track. */
export function isOnDormantTrack(railway: LoopRailway, tile: TileCoordinate): boolean {
  return railway.dormantTrack[tileKey(tile)] !== undefined;
}

/** A station with nothing waiting on it yet. */
export function newLoopStation(id: LoopStationId, tile: TileCoordinate): LoopStation {
  return { id, tile: copyTile(tile), goods: [], passengers: [], wants: {}, takesForStorage: {}, storage: {} };
}

export type LoopStationResult =
  | { readonly placed: true; readonly station: LoopStation; readonly cost: ResourceAmounts }
  | { readonly placed: false; readonly refusal: LoopStationRefusal };

export function placeLoopStation(railway: LoopRailway, tile: TileCoordinate, settings: LoopRailwaySettings, issueId: IssueLoopRailwayId): LoopStationResult {
  const refusal = findLoopStationRefusal(railway, tile, settings);
  if (refusal !== null) {
    return { placed: false, refusal };
  }
  const station = newLoopStation(issueId('loopStation'), tile);
  if (isOnDormantTrack(railway, tile)) {
    railway.closedStations[station.id] = station;
  } else {
    railway.stations[station.id] = station;
  }
  return { placed: true, station, cost: { ...settings.track.stationCost } };
}

/** What a removed station leaves behind for integration to deal with. */
export interface RemovedLoopStation {
  readonly station: LoopStation;
  readonly refund: ResourceAmounts;
}

/**
 * Removes the station. Trains drop their calls there; goods and passengers
 * aboard bound for it come off at their next call instead.
 */
export function removeLoopStation(railway: LoopRailway, stationId: LoopStationId, settings: LoopRailwaySettings): RemovedLoopStation | null {
  const closed = railway.closedStations[stationId];
  if (closed !== undefined) {
    delete railway.closedStations[stationId];
    return { station: closed, refund: { ...settings.track.stationCost } };
  }
  const station = railway.stations[stationId];
  if (station === undefined) {
    return null;
  }
  delete railway.stations[stationId];
  delete railway.tally.lastCallTickByStationId[stationId];
  for (const otherStation of Object.values(railway.stations)) {
    otherStation.goods = otherStation.goods.filter((lot) => lot.destination.kind !== 'station' || lot.destination.stationId !== stationId);
    otherStation.passengers = otherStation.passengers.filter((group) => group.destinationStationId !== stationId);
  }
  for (const train of Object.values(railway.trains)) {
    train.plan = [];
    train.goods.filter((load) => load.toStationId === stationId).forEach((load) => (load.toStationId = null));
    train.passengers.filter((group) => group.toStationId === stationId).forEach((group) => (group.toStationId = null));
    if (train.activity.kind !== 'running' && train.activity.stationId === stationId) {
      train.activity = { kind: 'running' };
    }
  }
  return { station, refund: { ...settings.track.stationCost } };
}

/** The key that tells platform lots apart: the good and where it goes. */
export function platformLotKey(resource: ResourceKind, destination: GoodsDestination): string {
  return `${resource}>${destination.kind === 'station' ? destination.stationId : 'any'}`;
}

/** Puts goods on the platform, as far as there is room for that good; returns how many went on. */
export function addGoodsToPlatform(station: LoopStation, resource: ResourceKind, amount: number, destination: GoodsDestination, tick: number, settings: LoopRailwaySettings): number {
  const already = station.goods.filter((lot) => lot.resource === resource).reduce((total, lot) => total + lot.amount, 0);
  const accepted = Math.max(0, Math.min(amount, settings.track.stationPlatformCapacityPerResource - already));
  if (accepted === 0) {
    return 0;
  }
  const key = platformLotKey(resource, destination);
  const lot = station.goods.find((candidate) => platformLotKey(candidate.resource, candidate.destination) === key);
  if (lot === undefined) {
    const added: PlatformGoods = { resource, amount: accepted, destination, waitingSinceTick: tick };
    station.goods.push(added);
  } else {
    lot.amount += accepted;
  }
  return accepted;
}

/** Takes goods off the platform (a cart fetching them); returns how many were taken. */
export function takeGoodsFromPlatform(station: LoopStation, resource: ResourceKind, amount: number): number {
  let left = amount;
  for (const lot of station.goods.filter((candidate) => candidate.resource === resource)) {
    const taken = Math.min(left, lot.amount);
    lot.amount -= taken;
    left -= taken;
  }
  station.goods = station.goods.filter((lot) => lot.amount > 0);
  return amount - left;
}

/** What the buildings the station serves want brought, and what it takes beyond that for island storage. */
export function setStationWants(station: LoopStation, wants: ResourceAmounts, takesForStorage: ResourceAmounts = {}): void {
  station.wants = { ...wants };
  station.takesForStorage = { ...takesForStorage };
}

/** A waiting worker gives up (their journey changed); returns true if they were waiting here. */
export function withdrawWaitingPassenger(station: LoopStation, workerId: WorkerId): boolean {
  const group = station.passengers.find((candidate) => candidate.workerIds.includes(workerId));
  if (group === undefined) {
    return false;
  }
  group.workerIds = group.workerIds.filter((id) => id !== workerId);
  group.count -= 1;
  station.passengers = station.passengers.filter((candidate) => candidate.count > 0);
  return true;
}

/** Passengers arrive on the platform bound for a station; workers may be named or only counted. */
export function addWaitingPassengers(station: LoopStation, destinationStationId: LoopStationId, workerIds: readonly WorkerId[], count: number, tick: number): void {
  if (count <= 0 || destinationStationId === station.id) {
    return;
  }
  const group = station.passengers.find((candidate) => candidate.destinationStationId === destinationStationId);
  if (group === undefined) {
    const added: WaitingPassengers = { destinationStationId, workerIds: [...workerIds], count, waitingSinceTick: tick };
    station.passengers.push(added);
  } else {
    group.workerIds.push(...workerIds);
    group.count += count;
  }
}
