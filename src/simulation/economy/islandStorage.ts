// The island storage rule: what an island can spend on construction is the
// combined contents of its storehouses (depots and harbours). A storehouse
// still under construction holds nothing and does not count.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import type { Building } from './buildingState';
import { storeInBuilding, takeFromBuilding } from './buildingStorage';
import { isComplete } from './constructionSites';
import { addAmounts, isNothing, positiveEntriesOf } from './resourceAmounts';

/** The island's complete depots and harbours, oldest first. */
export function storehousesOnIsland(state: GameState, data: GameData, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter(
    (building) => building.islandId === islandId && data.buildings[building.kind].isStorehouse && isComplete(building),
  );
}

export function islandStorageTotals(state: GameState, data: GameData, islandId: IslandId): ResourceAmounts {
  return storehousesOnIsland(state, data, islandId).reduce<ResourceAmounts>(
    (total, storehouse) => addAmounts(total, storehouse.storage),
    {},
  );
}

/** The most of any one resource the island's storehouses hold when full: nothing dearer can be paid for in one go. */
export function mostStoredOnIsland(state: GameState, data: GameData, islandId: IslandId): number {
  return storehousesOnIsland(state, data, islandId).reduce((total, storehouse) => total + data.buildings[storehouse.kind].storageCapacityPerResource, 0);
}

/** Takes the amounts from the island's storehouses, oldest first. The caller checks they are there. */
export function takeFromIslandStorage(
  state: GameState,
  data: GameData,
  islandId: IslandId,
  amounts: ResourceAmounts,
): void {
  for (const [resource, quantity] of positiveEntriesOf(amounts)) {
    let stillToTake = quantity;
    for (const storehouse of storehousesOnIsland(state, data, islandId)) {
      stillToTake -= takeFromBuilding(storehouse, resource, stillToTake);
    }
  }
}

/**
 * Stores into the island's storehouses, oldest first. Refunds and rescued
 * goods must never vanish, so whatever does not fit anywhere is piled into
 * the oldest storehouse above its limit; it simply takes no deliveries of
 * that good until the pile is spent below the limit again.
 */
export function storeOnIsland(state: GameState, data: GameData, islandId: IslandId, amounts: ResourceAmounts): void {
  const storehouses = storehousesOnIsland(state, data, islandId);
  let leftOver = amounts;
  for (const storehouse of storehouses) {
    if (isNothing(leftOver)) {
      return;
    }
    leftOver = storeInBuilding(storehouse, leftOver, data);
  }
  const oldest = storehouses[0];
  if (oldest !== undefined) {
    oldest.storage = addAmounts(oldest.storage, leftOver);
  }
}
