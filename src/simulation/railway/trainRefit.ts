// Refitting a train: giving it a new set of wagons. Wagons added are paid
// for at their price; wagons dropped are refunded as a train is (see
// trainPurchase). The train keeps its id, overrides, cargo and passengers;
// the caller deals with any beyond its new capacity.

import type { ResourceAmounts, WagonKind } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import { addAmounts } from '../economy/resourceAmounts';
import { mainLineHolds } from './railwayCapacity';
import type { Railway, Train, TrainId } from './railwayState';
import { freePlacesOnMainLine, occupancyOf } from './trainPlacement';
import { scaledDown, type TrainPurchaseRefusal } from './trainPurchase';

export type TrainRefitRefusal = TrainPurchaseRefusal | 'noSuchTrain';

export interface TrainRefitCosts {
  /** What the wagons added cost. */
  readonly extraCost: ResourceAmounts;
  /** What comes back for the wagons dropped. */
  readonly refund: ResourceAmounts;
}

export type TrainRefitResult =
  | ({ readonly refitted: true; readonly train: Train } & TrainRefitCosts)
  | { readonly refitted: false; readonly refusal: TrainRefitRefusal };

/** Null if the train could be given these wagons, as far as can be told without looking for a gap; otherwise why not. */
export function findTrainRefitRefusal(railway: Railway, trainId: TrainId, wagons: readonly WagonKind[], settings: RailwaySettings): TrainRefitRefusal | null {
  if (railway.trains[trainId] === undefined) {
    return 'noSuchTrain';
  }
  if (wagons.length > settings.trains.maximumWagons) {
    return 'tooManyWagons';
  }
  const otherCounts = Object.values(railway.trains)
    .filter((other) => other.id !== trainId)
    .map((other) => other.wagons.length);
  return mainLineHolds(railway, [...otherCounts, wagons.length], settings) ? null : 'railwayFull';
}

export function refitCostsOf(current: readonly WagonKind[], wanted: readonly WagonKind[], settings: RailwaySettings): TrainRefitCosts {
  const priceOf = (wagons: readonly WagonKind[]) => wagons.reduce<ResourceAmounts>((total, wagon) => addAmounts(total, settings.wagons[wagon].cost), {});
  return {
    extraCost: priceOf(wagonsBeyond(wanted, current)),
    refund: scaledDown(priceOf(wagonsBeyond(current, wanted)), settings.trainRefundFraction),
  };
}

/**
 * Gives the train a new set of wagons. It is lifted off and set down afresh
 * near its front, standing still and facing the way trains run, as when
 * bought.
 */
export function refitTrain(railway: Railway, trainId: TrainId, wagons: readonly WagonKind[], settings: RailwaySettings): TrainRefitResult {
  const refusal = findTrainRefitRefusal(railway, trainId, wagons, settings);
  const train = railway.trains[trainId];
  if (refusal !== null || train === undefined) {
    return { refitted: false, refusal: refusal ?? 'noSuchTrain' };
  }
  const nearTile = train.trail.tiles[1] ?? train.trail.tiles[0] ?? null;
  const occupancy = occupancyOf(railway, settings, new Set([trainId]));
  const [trail] = freePlacesOnMainLine(railway, wagons.length, occupancy, settings, nearTile);
  if (trail === undefined) {
    return { refitted: false, refusal: 'noGapForTrain' };
  }
  const refitted: Train = { ...train, wagons: [...wagons], trail, locomotiveAtFront: true, activity: { kind: 'running' }, branchTrip: null, holdReason: null };
  railway.trains[trainId] = refitted;
  return { refitted: true, train: refitted, ...refitCostsOf(train.wagons, wagons, settings) };
}

/** The wagons of `wanted` not matched by one of the same kind in `existing`. */
function wagonsBeyond(wanted: readonly WagonKind[], existing: readonly WagonKind[]): WagonKind[] {
  const left = [...existing];
  return wanted.filter((wagon) => {
    const index = left.indexOf(wagon);
    if (index === -1) {
      return true;
    }
    left.splice(index, 1);
    return false;
  });
}
