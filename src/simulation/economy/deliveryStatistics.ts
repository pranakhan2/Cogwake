// Keeping the running total of goods brought into storehouses, which the
// "First timber" milestone measures. Call it whenever goods arrive in a depot
// or harbour by collection, train or ship, but not for construction refunds.

import type { ResourceKind } from '../../game-data';
import type { GameState } from '../GameState';
import { amountOf } from './resourceAmounts';

export function recordDeliveryToStorehouse(state: GameState, resource: ResourceKind, quantity: number): void {
  if (quantity <= 0) {
    return;
  }
  const delivered = state.statistics.resourcesDeliveredToStorehouses;
  delivered[resource] = amountOf(delivered, resource) + quantity;
}
