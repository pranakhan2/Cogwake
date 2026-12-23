// Keeping the running totals that counted milestones and the interface's
// figures measure (see statistics). Call these whenever the thing happens,
// never for construction refunds or starting stock.

import type { ResourceKind } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { amountOf } from './resourceAmounts';

/** Goods arrived in a depot or harbour by cart or ship. */
export function recordDeliveryToStorehouse(state: GameState, resource: ResourceKind, quantity: number): void {
  if (quantity <= 0) {
    return;
  }
  const delivered = state.statistics.resourcesDeliveredToStorehouses;
  delivered[resource] = amountOf(delivered, resource) + quantity;
}

/** Goods a ship has put down at a harbour on the island. */
export function recordGoodsLanded(state: GameState, islandId: IslandId, quantity: number): void {
  if (quantity <= 0) {
    return;
  }
  const landed = state.statistics.goodsLandedByShipsByIslandId;
  landed[islandId] = (landed[islandId] ?? 0) + quantity;
}

/** A cottage has eaten one unit of this food. */
export function recordMealEaten(state: GameState, food: ResourceKind): void {
  const eaten = state.statistics.foodEatenInCottages;
  eaten[food] = amountOf(eaten, food) + 1;
  state.statistics.mealsEatenInCottages += 1;
}
