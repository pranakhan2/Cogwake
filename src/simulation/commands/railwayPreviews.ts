// Pure previews of the railway and road commands that are not building jobs
// (those are in works/worksPreviews): buying and refitting a train, removing
// track and removing road. The interface shows their cost, refund and the
// reason for a refusal before the player commits; the commands use the same
// rules. Nothing is changed.

import type { GameData, ResourceAmounts, WagonKind } from '../../game-data';
import { islandStorageTotals } from '../economy/islandStorage';
import { covers, shortfallBetween } from '../economy/resourceAmounts';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import type { TrainId } from '../railway/railwayState';
import { planTrackRemoval, type TrackRemovalPlan } from '../railway/trackRemoval';
import { findTrainPurchaseRefusal, trainCost } from '../railway/trainPurchase';
import { findTrainRefitRefusal, refitCostsOf } from '../railway/trainRefit';
import { planRoadRemoval, roadRemovalRefund } from '../roads/roadRemoval';
import type { RoadTile } from '../roads/roadState';
import { findTrain } from '../trains/trainLookup';
import { islandOfDrag } from '../works/worksPreviews';
import type { TileCoordinate } from '../world/worldState';
import type { Refusal } from './commandTypes';

export interface TrainPurchasePreview {
  readonly cost: ResourceAmounts;
  /** Null if the train can be bought now (a gap is looked for only when it is). */
  readonly refusal: Refusal | null;
}

export function previewTrainPurchase(state: GameState, data: GameData, islandId: IslandId, wagons: readonly WagonKind[]): TrainPurchasePreview {
  const cost = trainCost(wagons, data.railway);
  const railway = state.railways[islandId];
  if (railway === undefined) {
    return { cost, refusal: { reason: 'noRailwayOnIsland' } };
  }
  const purchaseRefusal = findTrainPurchaseRefusal(railway, wagons, data.railway);
  if (purchaseRefusal !== null) {
    return { cost, refusal: { reason: 'trainNotBought', purchaseRefusal } };
  }
  return { cost, refusal: affordRefusal(state, data, islandId, cost) };
}

export interface TrainRefitPreview {
  readonly extraCost: ResourceAmounts;
  readonly refund: ResourceAmounts;
  readonly refusal: Refusal | null;
}

export function previewTrainRefit(state: GameState, data: GameData, trainId: TrainId, wagons: readonly WagonKind[]): TrainRefitPreview {
  const found = findTrain(state, trainId);
  if (found === null) {
    return { extraCost: {}, refund: {}, refusal: { reason: 'trainNotFound' } };
  }
  const costs = refitCostsOf(found.train.wagons, wagons, data.railway);
  const refitRefusal = findTrainRefitRefusal(found.railway, trainId, wagons, data.railway);
  if (refitRefusal !== null) {
    const refusal: Refusal = refitRefusal === 'noSuchTrain' ? { reason: 'trainNotFound' } : { reason: 'trainNotBought', purchaseRefusal: refitRefusal };
    return { ...costs, refusal };
  }
  return { ...costs, refusal: affordRefusal(state, data, found.railway.islandId, costs.extraCost) };
}

/** What dragging the removal tool over these tiles would take up and refund, or why it cannot; null when there is no railway there. */
export function previewTrackRemoval(state: GameState, data: GameData, drawnTiles: readonly TileCoordinate[]): TrackRemovalPlan | null {
  const islandId = islandOfDrag(state, drawnTiles);
  const railway = islandId === null ? undefined : state.railways[islandId];
  return railway === undefined ? null : planTrackRemoval(railway, drawnTiles, data.railway);
}

export interface RoadRemovalPreview {
  /** The road tiles that would go: those dragged over, and every tile of a bridge touched. Empty when there is no road there. */
  readonly tiles: readonly RoadTile[];
  readonly refund: ResourceAmounts;
}

export function previewRoadRemoval(state: GameState, data: GameData, drawnTiles: readonly TileCoordinate[]): RoadRemovalPreview {
  const tiles = planRoadRemoval(state.roads, drawnTiles);
  return { tiles, refund: roadRemovalRefund(tiles, data.roads) };
}

function affordRefusal(state: GameState, data: GameData, islandId: IslandId, cost: ResourceAmounts): Refusal | null {
  const available = islandStorageTotals(state, data, islandId);
  return covers(available, cost) ? null : { reason: 'cannotAfford', missingResources: shortfallBetween(available, cost) };
}
