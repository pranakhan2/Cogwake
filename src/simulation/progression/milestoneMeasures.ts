// How far the world has come towards each kind of milestone condition, as
// an amount achieved out of an amount required. Yes-or-no conditions (a
// harbour stands, a building has produced) measure 0 or 1 out of 1. Counted
// conditions measure the growth of a running total (see statistics) since
// progression.countsWhenMilestoneBegan, so only what happens while the goal
// is on screen counts.

import type { BuildingKind, GameData, IslandRole, MilestoneCondition, ResourceKind } from '../../game-data';
import { isComplete } from '../economy/constructionSites';
import { islandStorageTotals } from '../economy/islandStorage';
import { amountOf } from '../economy/resourceAmounts';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import type { Statistics } from '../statistics';
import type { MilestoneProgress } from './progressionState';

export function measureMilestoneCondition(state: GameState, data: GameData, condition: MilestoneCondition): MilestoneProgress {
  switch (condition.kind) {
    case 'stationsOnRailway':
      return { achieved: stationsOnIsland(state, condition.island), required: condition.stations };
    case 'trainDeliveries':
      return { achieved: sinceBegan(state, (totals) => totals.cargoUnitsDeliveredByTrain + totals.passengersCarriedByTrain), required: condition.deliveries };
    case 'goodsBroughtInByRoad':
      return { achieved: sinceBegan(state, (totals) => totals.goodsBroughtInByRoad), required: condition.amount };
    case 'deliveriesAroundLoop':
      return { achieved: sinceBegan(state, (totals) => totals.trainDeliveriesAroundLoops), required: condition.deliveries };
    case 'branchOrBridgeTrack':
      return { achieved: sinceBegan(state, (totals) => totals.branchAndBridgeTrackTilesBuilt), required: condition.tiles };
    case 'finishedBuildingOnIsland':
      return yesOrNo(finishedBuildingsOn(state, condition.building, condition.island) > 0);
    case 'finishedBuildingsOnIsland':
      return { achieved: finishedBuildingsOn(state, condition.building, condition.island), required: condition.count };
    case 'goodsLandedOnIsland':
      return { achieved: landedSinceBegan(state, islandIdsWithRole(state, condition.island)), required: condition.amount };
    case 'buildingProducedOnIsland':
      return yesOrNo(hasProducedOnIsland(state, condition.building, condition.island));
    case 'foodEaten':
      return { achieved: sinceBegan(state, (totals) => amountOf(totals.foodEatenInCottages, condition.food)), required: condition.amount };
    case 'resourceStoredOnIsland':
      return { achieved: storedOnIslandsWithRole(state, data, condition.island, condition.resource), required: condition.amount };
    case 'resourceStoredOnOneIsland':
      return { achieved: largestIslandStock(state, data, condition.resource), required: condition.amount };
  }
}

function sinceBegan(state: GameState, total: (statistics: Statistics) => number): number {
  return total(state.statistics) - total(state.progression.countsWhenMilestoneBegan);
}

function landedSinceBegan(state: GameState, islandIds: readonly IslandId[]): number {
  const landed = (statistics: Statistics) => islandIds.reduce((sum, islandId) => sum + (statistics.goodsLandedByShipsByIslandId[islandId] ?? 0), 0);
  return sinceBegan(state, landed);
}

function islandIdsWithRole(state: GameState, role: IslandRole): IslandId[] {
  return Object.values(state.islands)
    .filter((island) => island.role === role)
    .map((island) => island.id);
}

function stationsOnIsland(state: GameState, role: IslandRole): number {
  return islandIdsWithRole(state, role).reduce((total, islandId) => total + Object.keys(state.railways[islandId]?.stations ?? {}).length, 0);
}

function yesOrNo(isMet: boolean): MilestoneProgress {
  return { achieved: isMet ? 1 : 0, required: 1 };
}

function storedOnIslandsWithRole(state: GameState, data: GameData, role: IslandRole, resource: ResourceKind): number {
  return islandIdsWithRole(state, role).reduce((total, islandId) => total + amountOf(islandStorageTotals(state, data, islandId), resource), 0);
}

function largestIslandStock(state: GameState, data: GameData, resource: ResourceKind): number {
  return Math.max(0, ...Object.keys(state.islands).map((islandId) => amountOf(islandStorageTotals(state, data, islandId), resource)));
}

function finishedBuildingsOn(state: GameState, buildingKind: BuildingKind, island: IslandRole): number {
  return Object.values(state.buildings).filter(
    (building) => building.kind === buildingKind && isComplete(building) && state.islands[building.islandId]?.role === island,
  ).length;
}

function hasProducedOnIsland(state: GameState, buildingKind: BuildingKind, island: IslandRole): boolean {
  return Object.values(state.buildings).some(
    (building) =>
      building.kind === buildingKind && state.islands[building.islandId]?.role === island && (building.production?.completedCycles ?? 0) > 0,
  );
}
