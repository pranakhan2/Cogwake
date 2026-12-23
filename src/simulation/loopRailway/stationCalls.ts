// What a train does when it calls at a station on its round. It sets down
// everything aboard bound for the station (and anything whose station was
// removed, which goes on the platform for any station that wants it), then
// picks up what its round promised, as far as the platform has it and the
// wagons and carriages have room. Goods move in rounds of a few units of
// each good, passengers a few at a time; the train stands for as many
// rounds as that takes, and never less than a relaxed stop.

import type { ResourceKind } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { simulationConstants } from '../../game-data/simulationConstants';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { LoopRailway, LoopStation, LoopTrain, TrainCall } from './loopRailwayState';
import { addGoodsToPlatform, platformLotKey } from './loopStations';
import { loopTrainCapacity } from './loopTrainPhysics';
import { passengerLotKey } from './openJobs';

interface Moved {
  /** Units of each good moved, for counting loading rounds. */
  readonly goodsByResource: Map<ResourceKind, number>;
  passengers: number;
}

/** Carries out the call and returns how long the train stands there. */
export function callAtStation(railway: LoopRailway, train: LoopTrain, call: TrainCall, tick: number, settings: LoopRailwaySettings, events: LoopRailwayEvent[]): number {
  const station = railway.stations[call.stationId];
  if (station === undefined) {
    return 0;
  }
  events.push({ kind: 'trainArrived', trainId: train.id, stationId: station.id });
  const unloaded: Moved = { goodsByResource: new Map(), passengers: 0 };
  const loaded: Moved = { goodsByResource: new Map(), passengers: 0 };
  setDown(railway, train, station, tick, settings, unloaded, events);
  pickUp(railway, train, station, call, tick, settings, loaded, events);
  railway.tally.lastCallTickByStationId[station.id] = tick;
  const trains = settings.trains;
  const goodsRounds = (moved: Moved) => Math.ceil(Math.max(0, ...moved.goodsByResource.values()) / trains.loadingRoundUnits);
  const passengerRounds = Math.ceil((unloaded.passengers + loaded.passengers) / trains.passengersPerLoadingRound);
  const rounds = goodsRounds(unloaded) + goodsRounds(loaded) + passengerRounds;
  return Math.max(trains.shortestStopSeconds, rounds * trains.loadingRoundSeconds);
}

function setDown(railway: LoopRailway, train: LoopTrain, station: LoopStation, tick: number, settings: LoopRailwaySettings, moved: Moved, events: LoopRailwayEvent[]): void {
  for (const load of train.goods.filter((aboard) => aboard.toStationId === station.id || aboard.toStationId === null)) {
    if (load.toStationId === null) {
      addGoodsToPlatform(station, load.resource, load.amount, { kind: 'anyStationWanting' }, tick, settings);
    } else {
      station.wants[load.resource] = Math.max(0, (station.wants[load.resource] ?? 0) - load.amount);
      railway.tally.goodsDeliveredThisMinute += load.amount;
      events.push({ kind: 'goodsDelivered', trainId: train.id, stationId: station.id, resource: load.resource, amount: load.amount });
    }
    moved.goodsByResource.set(load.resource, (moved.goodsByResource.get(load.resource) ?? 0) + load.amount);
  }
  train.goods = train.goods.filter((aboard) => aboard.toStationId !== station.id && aboard.toStationId !== null);
  for (const group of train.passengers.filter((aboard) => aboard.toStationId === station.id || aboard.toStationId === null)) {
    railway.tally.passengersSetDownThisMinute += group.count;
    moved.passengers += group.count;
    events.push({ kind: 'passengersSetDown', trainId: train.id, stationId: station.id, workerIds: group.workerIds, count: group.count });
  }
  train.passengers = train.passengers.filter((aboard) => aboard.toStationId !== station.id && aboard.toStationId !== null);
}

function pickUp(railway: LoopRailway, train: LoopTrain, station: LoopStation, call: TrainCall, tick: number, settings: LoopRailwaySettings, moved: Moved, events: LoopRailwayEvent[]): void {
  const capacity = loopTrainCapacity(train, settings);
  for (const load of call.pickUps) {
    if (load.kind === 'goods' && load.resource !== null) {
      const room = capacity.goodsUnits - train.goods.reduce((total, aboard) => total + aboard.amount, 0);
      const lot = station.goods.find((candidate) => platformLotKey(candidate.resource, candidate.destination) === load.lotKey);
      const amount = Math.min(load.amount, lot?.amount ?? 0, room);
      if (lot === undefined || amount <= 0) {
        continue;
      }
      lot.amount -= amount;
      recordWait(railway, lot.waitingSinceTick, tick, amount);
      // What stays waits afresh, or a pile that never empties would always seem the
      // longest kept waiting and take the train from everyone else.
      lot.waitingSinceTick = tick;
      const aboard = train.goods.find((existing) => existing.resource === load.resource && existing.toStationId === load.toStationId);
      if (aboard === undefined) {
        train.goods.push({ resource: load.resource, amount, toStationId: load.toStationId });
      } else {
        aboard.amount += amount;
      }
      moved.goodsByResource.set(load.resource, (moved.goodsByResource.get(load.resource) ?? 0) + amount);
      events.push({ kind: 'goodsPickedUp', trainId: train.id, stationId: station.id, resource: load.resource, amount });
    } else if (load.kind === 'passengers') {
      boardPassengers(railway, train, station, load.toStationId, load.amount, capacity.seats, tick, moved, events);
    }
  }
  station.goods = station.goods.filter((lot) => lot.amount > 0);
  station.passengers = station.passengers.filter((group) => group.count > 0);
}

function boardPassengers(railway: LoopRailway, train: LoopTrain, station: LoopStation, toStationId: string, wanted: number, seats: number, tick: number, moved: Moved, events: LoopRailwayEvent[]): void {
  const group = station.passengers.find((candidate) => passengerLotKey(candidate.destinationStationId) === passengerLotKey(toStationId));
  const room = seats - train.passengers.reduce((total, aboard) => total + aboard.count, 0);
  const count = Math.min(wanted, group?.count ?? 0, room);
  if (group === undefined || count <= 0) {
    return;
  }
  const workerIds = group.workerIds.splice(0, Math.min(count, group.workerIds.length));
  group.count -= count;
  recordWait(railway, group.waitingSinceTick, tick, count);
  const aboard = train.passengers.find((existing) => existing.toStationId === toStationId);
  if (aboard === undefined) {
    train.passengers.push({ toStationId, workerIds, count });
  } else {
    aboard.workerIds.push(...workerIds);
    aboard.count += count;
  }
  moved.passengers += count;
  events.push({ kind: 'passengersBoarded', trainId: train.id, stationId: station.id, workerIds, count });
}

function recordWait(railway: LoopRailway, sinceTick: number, tick: number, units: number): void {
  railway.tally.waitSecondsPickedUp += (Math.max(0, tick - sinceTick) / simulationConstants.ticksPerSecond) * units;
  railway.tally.unitsPickedUp += units;
}
