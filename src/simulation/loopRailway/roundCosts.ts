// Pricing a train's round for the dispatcher: how long it takes (running
// between calls plus a relaxed stop at each), and how much room is left in
// the wagons or carriages over a stretch of it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { LoopTrain, TrainCall } from './loopRailwayState';
import { secondsFromTileToStation, type RouteTables } from './routeTables';

export function roundSeconds(calls: readonly TrainCall[], tables: RouteTables, position: number, settings: LoopRailwaySettings): number {
  let seconds = 0;
  let from = position;
  for (const call of calls) {
    seconds += secondsFromTileToStation(tables, from, call.stationId) + settings.trains.shortestStopSeconds;
    from = tables.stationIndex.get(call.stationId) ?? from;
  }
  return seconds;
}

/**
 * Room left for goods (or passengers) from just before call `fromCall` to
 * just before call `toCall`, given what is aboard and what the round picks
 * up and sets down on the way.
 */
export function spareRoomBetween(calls: readonly TrainCall[], train: LoopTrain, kind: 'goods' | 'passengers', room: number, fromCall: number, toCall: number): number {
  let load = kind === 'goods' ? train.goods.reduce((total, aboard) => total + aboard.amount, 0) : train.passengers.reduce((total, group) => total + group.count, 0);
  let fullest = fromCall === 0 ? load : 0;
  calls.forEach((call, index) => {
    const amountOf = (loads: TrainCall['pickUps']) => loads.filter((entry) => entry.kind === kind).reduce((total, entry) => total + entry.amount, 0);
    load += amountOf(call.pickUps) - amountOf(call.setDowns);
    if (index >= fromCall - 1 && index < toCall) {
      fullest = Math.max(fullest, load);
    }
  });
  return room - fullest;
}
