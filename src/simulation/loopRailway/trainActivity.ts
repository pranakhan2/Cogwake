// What each train is up to, as plain data the interface can put into words:
// "fetching 8 wood from Mill Halt for Quarry Halt", "taking 3 workers to
// Cottage Row", "nothing to do, circulating". It is read from the train's
// round: the first call says what it is doing now.

import type { ResourceKind } from '../../game-data';
import type { LoopStationId, LoopTrain, LoopTrainHoldReason } from './loopRailwayState';

export type LoopTrainErrand =
  | { readonly kind: 'deliveringGoods'; readonly resource: ResourceKind; readonly amount: number; readonly toStationId: LoopStationId }
  | { readonly kind: 'takingPassengers'; readonly count: number; readonly toStationId: LoopStationId }
  | { readonly kind: 'fetchingGoods'; readonly resource: ResourceKind; readonly amount: number; readonly fromStationId: LoopStationId; readonly toStationId: LoopStationId }
  | { readonly kind: 'fetchingPassengers'; readonly count: number; readonly fromStationId: LoopStationId; readonly toStationId: LoopStationId }
  | { readonly kind: 'circulating' } // Nothing to do: running gently round until work turns up.
  | { readonly kind: 'resting'; readonly stationId: LoopStationId }; // Nothing to do, standing at a quiet platform.

export type LoopTrainMotion = 'running' | 'atStation' | 'resting' | LoopTrainHoldReason;

export interface LoopTrainActivityFigures {
  readonly trainId: string;
  readonly errand: LoopTrainErrand;
  /** Where the train is in its errand: running, calling at a station, or held up (and why). */
  readonly motion: LoopTrainMotion;
  /** The stations still to call at, in order. */
  readonly nextStationIds: readonly LoopStationId[];
  readonly goodsAboard: number;
  readonly passengersAboard: number;
}

export function trainActivityOf(train: LoopTrain): LoopTrainActivityFigures {
  return {
    trainId: train.id,
    errand: errandOf(train),
    motion: train.activity.kind !== 'running' ? train.activity.kind : (train.holdReason ?? 'running'),
    nextStationIds: train.plan.map((call) => call.stationId),
    goodsAboard: train.goods.reduce((total, load) => total + load.amount, 0),
    passengersAboard: train.passengers.reduce((total, group) => total + group.count, 0),
  };
}

function errandOf(train: LoopTrain): LoopTrainErrand {
  const [firstCall] = train.plan;
  if (firstCall === undefined) {
    return train.activity.kind === 'resting' ? { kind: 'resting', stationId: train.activity.stationId } : { kind: 'circulating' };
  }
  const goodsOff = firstCall.setDowns.find((load) => load.kind === 'goods' && load.resource !== null);
  if (goodsOff?.resource !== undefined && goodsOff.resource !== null) {
    return { kind: 'deliveringGoods', resource: goodsOff.resource, amount: sumFor(firstCall.setDowns, 'goods', goodsOff.resource), toStationId: firstCall.stationId };
  }
  if (firstCall.setDowns.some((load) => load.kind === 'passengers')) {
    return { kind: 'takingPassengers', count: sumFor(firstCall.setDowns, 'passengers', null), toStationId: firstCall.stationId };
  }
  const pickUp = firstCall.pickUps[0];
  if (pickUp === undefined) {
    return { kind: 'circulating' };
  }
  if (pickUp.kind === 'goods' && pickUp.resource !== null) {
    const sameErrand = firstCall.pickUps.filter((load) => load.resource === pickUp.resource && load.toStationId === pickUp.toStationId);
    return { kind: 'fetchingGoods', resource: pickUp.resource, amount: sameErrand.reduce((total, load) => total + load.amount, 0), fromStationId: firstCall.stationId, toStationId: pickUp.toStationId };
  }
  return { kind: 'fetchingPassengers', count: pickUp.amount, fromStationId: firstCall.stationId, toStationId: pickUp.toStationId };
}

function sumFor(loads: LoopTrain['plan'][number]['setDowns'], kind: 'goods' | 'passengers', resource: ResourceKind | null): number {
  return loads.filter((load) => load.kind === kind && (resource === null || load.resource === resource)).reduce((total, load) => total + load.amount, 0);
}
