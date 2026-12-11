// Putting goods into and taking them out of one building's storage,
// respecting its per-resource capacity.

import type { GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import type { Building } from './buildingState';
import { amountOf, positiveEntriesOf } from './resourceAmounts';

export function freeSpaceFor(building: Building, resource: ResourceKind, data: GameData): number {
  const capacity = data.buildings[building.kind].storageCapacityPerResource;
  return Math.max(0, capacity - amountOf(building.storage, resource));
}

/** Stores as much as fits and returns what did not fit. */
export function storeInBuilding(building: Building, amounts: ResourceAmounts, data: GameData): ResourceAmounts {
  const leftOver: ResourceAmounts = {};
  for (const [resource, quantity] of positiveEntriesOf(amounts)) {
    const stored = Math.min(quantity, freeSpaceFor(building, resource, data));
    building.storage[resource] = amountOf(building.storage, resource) + stored;
    if (quantity > stored) {
      leftOver[resource] = quantity - stored;
    }
  }
  return leftOver;
}

/** Takes up to `quantity` of one resource and returns how much was actually taken. */
export function takeFromBuilding(building: Building, resource: ResourceKind, quantity: number): number {
  const taken = Math.min(quantity, amountOf(building.storage, resource));
  const remaining = amountOf(building.storage, resource) - taken;
  if (remaining > 0) {
    building.storage[resource] = remaining;
  } else {
    delete building.storage[resource];
  }
  return taken;
}
