// Pure previews of the railway and road commands that are not building jobs
// (those are in works/worksPreviews): buying and refitting a train, taking
// up track and removing road. The interface shows their cost, refund and the
// reason for a refusal before the player commits; the commands use the same
// rules. Nothing is changed.

import type { GameData, ResourceAmounts, WagonKind } from '../../game-data';
import { islandStorageTotals } from '../economy/islandStorage';
import { covers, shortfallBetween } from '../economy/resourceAmounts';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import {
  findLoopTrainPurchaseRefusal,
  findLoopTrainRefitRefusal,
  loopTrainCost,
  previewTrackRemoval as previewLoopTrackRemoval,
  refitCostsOf,
  type LoopTrainId,
  type TrackRemovalPreview,
} from '../loopRailway';
import { planRoadRemoval, roadRemovalRefund } from '../roads/roadRemoval';
import type { RoadTile } from '../roads/roadState';
import { findTrain } from '../trains/trainLookup';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { Refusal } from './commandTypes';

export interface TrainPurchasePreview {
  readonly cost: ResourceAmounts;
  /** Null if the train can be bought now (a gap is looked for only when it is). */
  readonly refusal: Refusal | null;
}

export function previewTrainPurchase(state: GameState, data: GameData, islandId: IslandId, wagons: readonly WagonKind[]): TrainPurchasePreview {
  const cost = loopTrainCost(wagons, data.railway);
  const railway = state.railways[islandId];
  if (railway === undefined) {
    return { cost, refusal: { reason: 'noRailwayOnIsland' } };
  }
  const purchaseRefusal = findLoopTrainPurchaseRefusal(railway, wagons, data.railway);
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

export function previewTrainRefit(state: GameState, data: GameData, trainId: LoopTrainId, wagons: readonly WagonKind[]): TrainRefitPreview {
  const found = findTrain(state, trainId);
  if (found === null) {
    return { extraCost: {}, refund: {}, refusal: { reason: 'trainNotFound' } };
  }
  const costs = refitCostsOf(found.train.wagons, wagons, data.railway);
  const refitRefusal = findLoopTrainRefitRefusal(found.railway, trainId, wagons, data.railway);
  if (refitRefusal !== null) {
    const refusal: Refusal = refitRefusal === 'noSuchTrain' ? { reason: 'trainNotFound' } : { reason: 'trainNotRefitted', refitRefusal };
    return { ...costs, refusal };
  }
  return { ...costs, refusal: affordRefusal(state, data, found.railway.islandId, costs.extraCost) };
}

/** What fitting a steel locomotive to the train costs, and why it cannot be done now, if it cannot. */
export function previewSteelLocomotive(state: GameState, data: GameData, trainId: LoopTrainId): TrainPurchasePreview {
  const cost = data.railway.track.trains.steelLocomotive.extraCost;
  const found = findTrain(state, trainId);
  if (found === null) {
    return { cost, refusal: { reason: 'trainNotFound' } };
  }
  if (found.train.hasSteelLocomotive === true) {
    return { cost, refusal: { reason: 'alreadyASteelLocomotive' } };
  }
  return { cost, refusal: affordRefusal(state, data, found.railway.islandId, cost) };
}

/** What taking up the track through the tile would take with it and refund; null when there is no track in service there. */
export function previewTrackRemovalAt(state: GameState, data: GameData, tile: TileCoordinate): TrackRemovalPreview | null {
  const islandId = tileAt(state.map, tile)?.islandId ?? null;
  const railway = islandId === null ? undefined : state.railways[islandId];
  return railway === undefined ? null : previewLoopTrackRemoval(railway, tile, data.railway);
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
