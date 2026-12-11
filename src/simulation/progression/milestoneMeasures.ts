// How far the world has come towards each kind of milestone condition, as
// an amount achieved out of an amount required. Yes-or-no conditions (a sea
// route exists, a building has produced) measure 0 or 1 out of 1. Counted
// conditions measure from progression.countsWhenMilestoneBegan.

import type { BuildingKind, GameData, IslandRole, MilestoneCondition, ResourceKind } from '../../game-data';
import { islandStorageTotals } from '../economy/islandStorage';
import { amountOf } from '../economy/resourceAmounts';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import type { MilestoneProgress } from './progressionState';

export function measureMilestoneCondition(
  state: GameState,
  data: GameData,
  condition: MilestoneCondition,
): MilestoneProgress {
  switch (condition.kind) {
    case 'resourceDeliveredToStorehouses':
      return { achieved: deliveredSinceMilestoneBegan(state, condition.resource), required: condition.amount };
    case 'resourceStoredOnOneIsland':
      return { achieved: largestIslandStock(state, data, condition.resource), required: condition.amount };
    case 'mealsEatenInCottages':
      return { achieved: mealsSinceMilestoneBegan(state), required: condition.meals };
    case 'cargoDeliveredByTrain':
      return { achieved: cargoCarriedSinceMilestoneBegan(state), required: condition.cargoUnits };
    case 'seaRouteToIsland':
      return yesOrNo(hasSeaRouteFromHomeTo(state, condition.island));
    case 'buildingProducedOnIsland':
      return yesOrNo(hasProducedOnIsland(state, condition.building, condition.island));
  }
}

function deliveredSinceMilestoneBegan(state: GameState, resource: ResourceKind): number {
  const deliveredBefore = amountOf(state.progression.countsWhenMilestoneBegan.resourcesDeliveredToStorehouses, resource);
  return amountOf(state.statistics.resourcesDeliveredToStorehouses, resource) - deliveredBefore;
}

function cargoCarriedSinceMilestoneBegan(state: GameState): number {
  return state.statistics.cargoUnitsDeliveredByTrain - state.progression.countsWhenMilestoneBegan.cargoUnitsDeliveredByTrain;
}

function mealsSinceMilestoneBegan(state: GameState): number {
  return state.statistics.mealsEatenInCottages - state.progression.countsWhenMilestoneBegan.mealsEatenInCottages;
}

function yesOrNo(isMet: boolean): MilestoneProgress {
  return { achieved: isMet ? 1 : 0, required: 1 };
}

function largestIslandStock(state: GameState, data: GameData, resource: ResourceKind): number {
  return Math.max(
    0,
    ...Object.keys(state.islands).map((islandId) => amountOf(islandStorageTotals(state, data, islandId), resource)),
  );
}

/** A sea route with a harbour on the home island at one end and one on `island` at the other. */
function hasSeaRouteFromHomeTo(state: GameState, island: IslandRole): boolean {
  const roleOfHarbour = (harbourId: BuildingId): IslandRole | null => {
    const harbour = state.buildings[harbourId];
    return harbour === undefined ? null : (state.islands[harbour.islandId]?.role ?? null);
  };
  return Object.values(state.seaRoutes).some((route) => {
    const endRoles = [roleOfHarbour(route.originHarbourId), roleOfHarbour(route.destinationHarbourId)];
    return endRoles.includes('home') && endRoles.includes(island);
  });
}

function hasProducedOnIsland(state: GameState, buildingKind: BuildingKind, island: IslandRole): boolean {
  return Object.values(state.buildings).some(
    (building) =>
      building.kind === buildingKind &&
      state.islands[building.islandId]?.role === island &&
      (building.production?.completedCycles ?? 0) > 0,
  );
}
