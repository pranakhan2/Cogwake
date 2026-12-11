// Buying and removing trains (docs/GAME_DESIGN.md section 8, "Trains"). The
// player chooses each train's wagons; a new train is set down on the main
// line, near the tile the player asks for if there is room there, facing the
// way trains run, ready to depart. Removing a train hands back what it
// carried so integration can return its goods and set down its passengers.

import type { ResourceAmounts } from '../../game-data';
import type { RailwaySettings, WagonKind } from '../../game-data/railway';
import { addAmounts } from '../economy/resourceAmounts';
import type { TileCoordinate } from '../world/worldState';
import { mainLineHolds, wagonCountsOf } from './railwayCapacity';
import type { IssueRailwayId, Railway, Train, TrainId, TrainOverrides } from './railwayState';
import { freePlacesOnMainLine, occupancyOf } from './trainPlacement';

export type TrainPurchaseRefusal =
  | 'noTrack' // The railway has no main line to run on.
  | 'tooManyWagons'
  | 'railwayFull' // Another train would not leave room for every train to keep moving; lay more track.
  | 'noGapForTrain'; // There is room in total, but no gap long enough right now; try again shortly.

export type TrainPurchaseResult =
  | { readonly bought: true; readonly train: Train; readonly cost: ResourceAmounts }
  | { readonly bought: false; readonly refusal: TrainPurchaseRefusal };

export function defaultTrainOverrides(): TrainOverrides {
  return { skippedStationIds: [], servesBranches: true, service: 'passengersAndFreight', stationCargoOrders: {} };
}

export function trainCost(wagons: readonly WagonKind[], settings: RailwaySettings): ResourceAmounts {
  return wagons.reduce<ResourceAmounts>((total, wagon) => addAmounts(total, settings.wagons[wagon].cost), settings.trains.locomotiveCost);
}

export function findTrainPurchaseRefusal(railway: Railway, wagons: readonly WagonKind[], settings: RailwaySettings): TrainPurchaseRefusal | null {
  if (railway.mainLine.tiles.length < 2) {
    return 'noTrack';
  }
  if (wagons.length > settings.trains.maximumWagons) {
    return 'tooManyWagons';
  }
  if (!mainLineHolds(railway, [...wagonCountsOf(railway), wagons.length], settings)) {
    return 'railwayFull';
  }
  return null;
}

export function buyTrain(
  railway: Railway,
  wagons: readonly WagonKind[],
  settings: RailwaySettings,
  issueId: IssueRailwayId,
  nearTile: TileCoordinate | null = null,
): TrainPurchaseResult {
  const refusal = findTrainPurchaseRefusal(railway, wagons, settings);
  if (refusal !== null) {
    return { bought: false, refusal };
  }
  const [trail] = freePlacesOnMainLine(railway, wagons.length, occupancyOf(railway, settings), settings, nearTile);
  if (trail === undefined) {
    return { bought: false, refusal: 'noGapForTrain' };
  }
  const train: Train = {
    id: issueId('train'),
    wagons: [...wagons],
    trail,
    locomotiveAtFront: true,
    activity: { kind: 'running' },
    branchTrip: null,
    holdReason: null,
    overrides: defaultTrainOverrides(),
    cargo: [],
    passengerWorkerIds: [],
    odometerTiles: 0,
    timeSpent: { movingSeconds: 0, atStationSeconds: 0, behindTrainSeconds: 0, atJunctionSeconds: 0, atEndOfLineSeconds: 0 },
  };
  railway.trains[train.id] = train;
  return { bought: true, train, cost: trainCost(wagons, settings) };
}

/** Takes the train off the railway. Returns it (with its cargo and passengers) and the refund, or null if there is no such train. */
export function removeTrain(
  railway: Railway,
  trainId: TrainId,
  settings: RailwaySettings,
): { readonly train: Train; readonly refund: ResourceAmounts } | null {
  const train = railway.trains[trainId];
  if (train === undefined) {
    return null;
  }
  delete railway.trains[trainId];
  return { train, refund: scaledDown(trainCost(train.wagons, settings), settings.trainRefundFraction) };
}

/** A share of an amount, rounded down to whole units. */
export function scaledDown(amounts: ResourceAmounts, fraction: number): ResourceAmounts {
  const scaled: ResourceAmounts = {};
  for (const [resource, amount] of Object.entries(amounts) as [keyof ResourceAmounts, number | undefined][]) {
    scaled[resource] = Math.floor((amount ?? 0) * fraction + 1e-9);
  }
  return scaled;
}
