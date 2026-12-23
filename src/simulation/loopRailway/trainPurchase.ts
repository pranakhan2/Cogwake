// Buying, refitting and removing loop-railway trains: simple commands with
// costs. A train is set down on the network near the tile asked for, ready
// to go about its own business; there are no orders to give. With no clear
// place just then it is sent on its way and comes on at the first gap
// (trainDeliveries). The network must hold every train, on it or on the
// way, under the no-gridlock cap (trainCapacity), as it is now and once the
// circuits being built are finished.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { WagonKind } from '../../game-data/railway';
import { addAmounts } from '../economy/resourceAmounts';
import type { TileCoordinate } from '../world/worldState';
import type { IssueLoopRailwayId, LoopRailway, LoopTrain, LoopTrainId } from './loopRailwayState';
import { trimTrail } from '../railway/trainTrail';
import { loopTrainLengthTiles } from './loopTrainPhysics';
import { mostWagonsFor, platformsHoldTrain } from './steelLocomotive';
import { holdingOf, releaseHeld } from './trackHolding';
import { networkOf } from './trackNetwork';
import { networkHoldsTrains, wagonCountsOf } from './trainCapacity';
import { setDownOrSend } from './trainDeliveries';
import { freePlacesOnNetwork } from './trainPlacement';

export type LoopTrainPurchaseRefusal =
  | 'noTrack' // The island has no finished circuit yet.
  | 'tooManyWagons'
  | 'networkFull'; // Another train could jam the network; lay more track first.

export type LoopTrainPurchaseResult =
  /** onTheWay: no clear place just now; the train comes on at the first gap (event trainDelivered). */
  | { readonly bought: true; readonly train: LoopTrain; readonly cost: ResourceAmounts; readonly onTheWay: boolean }
  | { readonly bought: false; readonly refusal: LoopTrainPurchaseRefusal };

/** What a new train with these wagons costs, behind an ordinary locomotive. */
export function loopTrainCost(wagons: readonly WagonKind[], settings: LoopRailwaySettings): ResourceAmounts {
  return wagons.reduce<ResourceAmounts>((total, wagon) => addAmounts(total, settings.track.wagons[wagon].cost), settings.track.trains.locomotiveCost);
}

/** All that has been paid for a train, which removing it gives back: a steel locomotive's extra cost included. */
export function loopTrainRefund(train: Pick<LoopTrain, 'wagons' | 'hasSteelLocomotive'>, settings: LoopRailwaySettings): ResourceAmounts {
  const cost = loopTrainCost(train.wagons, settings);
  return train.hasSteelLocomotive === true ? addAmounts(cost, settings.track.trains.steelLocomotive.extraCost) : cost;
}

/** Whether trains with these wagon counts fit the network in service. */
export function railwayHoldsTrains(railway: LoopRailway, wagonCounts: readonly number[], settings: LoopRailwaySettings): boolean {
  return networkHoldsTrains(networkOf(railway), wagonCounts, settings);
}

export function findLoopTrainPurchaseRefusal(railway: LoopRailway, wagons: readonly WagonKind[], settings: LoopRailwaySettings): LoopTrainPurchaseRefusal | null {
  if (Object.keys(railway.track).length === 0) {
    return 'noTrack';
  }
  if (wagons.length > settings.track.trains.maximumWagons) {
    return 'tooManyWagons';
  }
  return railwayHoldsTrains(railway, [...wagonCountsOf(railway), wagons.length], settings) ? null : 'networkFull';
}

export function buyLoopTrain(railway: LoopRailway, wagons: readonly WagonKind[], settings: LoopRailwaySettings, issueId: IssueLoopRailwayId, nearTile: TileCoordinate | null = null): LoopTrainPurchaseResult {
  const refusal = findLoopTrainPurchaseRefusal(railway, wagons, settings);
  if (refusal !== null) {
    return { bought: false, refusal };
  }
  const train: LoopTrain = {
    id: issueId('loopTrain'),
    wagons: [...wagons],
    trail: { tiles: [], frontProgressTiles: 1 },
    reservedTiles: [],
    speedTilesPerSecond: 0,
    activity: { kind: 'running' },
    plan: [],
    goods: [],
    passengers: [],
    waitingSinceTick: null,
    holdReason: null,
    odometerTiles: 0,
    timeSpent: { movingSeconds: 0, atStationSeconds: 0, waitingSeconds: 0, restingSeconds: 0 },
  };
  const setDown = setDownOrSend(railway, train, nearTile, settings);
  return { bought: true, train, cost: loopTrainCost(wagons, settings), onTheWay: !setDown };
}

/** Takes the train off the railway (or calls it back on its way): returns it, with what it carries for integration to hand back, and the refund. */
export function removeLoopTrain(railway: LoopRailway, trainId: LoopTrainId, settings: LoopRailwaySettings): { readonly train: LoopTrain; readonly refund: ResourceAmounts } | null {
  const train = railway.trains[trainId] ?? railway.trainsOnTheWay.find((delivery) => delivery.train.id === trainId)?.train;
  if (train === undefined) {
    return null;
  }
  delete railway.trains[trainId];
  railway.trainsOnTheWay = railway.trainsOnTheWay.filter((delivery) => delivery.train.id !== trainId);
  return { train, refund: loopTrainRefund(train, settings) };
}

export type LoopTrainRefitRefusal =
  | Exclude<LoopTrainPurchaseRefusal, 'noTrack'>
  | 'noSuchTrain'
  | 'platformsTooShort' // Standing at one of the stations, so long a train would reach a junction.
  | 'goodsWouldNotFit'
  | 'noRoomRightNow'; // A longer train has no clear place just now; try again shortly.

export type LoopTrainRefitResult =
  | { readonly refitted: true; readonly train: LoopTrain; readonly extraCost: ResourceAmounts; readonly refund: ResourceAmounts }
  | { readonly refitted: false; readonly refusal: LoopTrainRefitRefusal };

/**
 * Gives a train new wagons, paying for those added and refunding those
 * dropped. A train no longer than before keeps its place and what it is
 * doing; a longer one is lifted and set down afresh near where it was,
 * standing still, or refused if there is no clear place just now. A train
 * on its way simply comes with its new wagons. Refused while it carries more
 * than the new wagons would hold.
 */
export function refitLoopTrain(railway: LoopRailway, trainId: LoopTrainId, wagons: readonly WagonKind[], settings: LoopRailwaySettings): LoopTrainRefitResult {
  const onTheWay = railway.trainsOnTheWay.find((delivery) => delivery.train.id === trainId)?.train;
  const train = railway.trains[trainId] ?? onTheWay;
  const refusal = findLoopTrainRefitRefusal(railway, trainId, wagons, settings);
  if (train === undefined || refusal !== null) {
    return { refitted: false, refusal: refusal ?? 'noSuchTrain' };
  }
  const costs = refitCostsOf(train.wagons, wagons, settings);
  if (onTheWay !== undefined || wagons.length <= train.wagons.length) {
    train.wagons = [...wagons];
    if (onTheWay === undefined) {
      trimTrail(train.trail, loopTrainLengthTiles(train, settings));
    }
    return { refitted: true, train, ...costs };
  }
  const holding = holdingOf(railway, settings);
  releaseHeld(holding, trainId);
  const [trail] = freePlacesOnNetwork(networkOf(railway), wagons.length, holding, settings, train.trail.tiles[0] ?? null);
  if (trail === undefined) {
    return { refitted: false, refusal: 'noRoomRightNow' };
  }
  const refitted: LoopTrain = { ...train, wagons: [...wagons], trail, reservedTiles: [], speedTilesPerSecond: 0, activity: { kind: 'running' }, plan: [], waitingSinceTick: null, holdReason: null };
  railway.trains[trainId] = refitted;
  return { refitted: true, train: refitted, ...costs };
}

/** Why the train cannot be given these wagons, short of finding room for a longer one (only known when it is tried); null if it can. */
export function findLoopTrainRefitRefusal(railway: LoopRailway, trainId: LoopTrainId, wagons: readonly WagonKind[], settings: LoopRailwaySettings): LoopTrainRefitRefusal | null {
  const train = railway.trains[trainId] ?? railway.trainsOnTheWay.find((delivery) => delivery.train.id === trainId)?.train;
  if (train === undefined) {
    return 'noSuchTrain';
  }
  if (wagons.length > mostWagonsFor(train, settings)) {
    return 'tooManyWagons';
  }
  if (!platformsHoldTrain(railway, wagons.length, settings)) {
    return 'platformsTooShort';
  }
  const others = wagonCountsOf(railway).filter((_count, index) => index !== trainIndexInCounts(railway, trainId));
  if (!railwayHoldsTrains(railway, [...others, wagons.length], settings)) {
    return 'networkFull';
  }
  const capacity = (kinds: readonly WagonKind[], key: 'cargoCapacityUnits' | 'passengerCapacity') => kinds.reduce((total, wagon) => total + settings.track.wagons[wagon][key], 0);
  const goodsAboard = train.goods.reduce((total, load) => total + load.amount, 0);
  const passengersAboard = train.passengers.reduce((total, group) => total + group.count, 0);
  return goodsAboard > capacity(wagons, 'cargoCapacityUnits') || passengersAboard > capacity(wagons, 'passengerCapacity') ? 'goodsWouldNotFit' : null;
}

/** Where the train's wagon count sits in wagonCountsOf (trains ordered by id). */
function trainIndexInCounts(railway: LoopRailway, trainId: LoopTrainId): number {
  const ids = [...Object.keys(railway.trains), ...railway.trainsOnTheWay.map((delivery) => delivery.train.id)];
  return ids.sort((first, second) => first.localeCompare(second)).indexOf(trainId);
}

/** What the new wagons cost, and what the wagons dropped give back. */
export function refitCostsOf(current: readonly WagonKind[], wanted: readonly WagonKind[], settings: LoopRailwaySettings): { extraCost: ResourceAmounts; refund: ResourceAmounts } {
  const priceOf = (kinds: readonly WagonKind[]) => kinds.reduce<ResourceAmounts>((total, wagon) => addAmounts(total, settings.track.wagons[wagon].cost), {});
  return { extraCost: priceOf(wagonsBeyond(wanted, current)), refund: priceOf(wagonsBeyond(current, wanted)) };
}

/** The wagons of `wanted` not matched by one of the same kind in `existing`. */
function wagonsBeyond(wanted: readonly WagonKind[], existing: readonly WagonKind[]): WagonKind[] {
  const left = [...existing];
  return wanted.filter((wagon) => {
    const index = left.indexOf(wagon);
    if (index !== -1) {
      left.splice(index, 1);
    }
    return index === -1;
  });
}
