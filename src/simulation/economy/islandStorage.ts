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

/** Stores into the island's storehouses, oldest first, and returns what did not fit anywhere. */
export function storeOnIsland(
  state: GameState,
  data: GameData,
  islandId: IslandId,
  amounts: ResourceAmounts,
): ResourceAmounts {
  let leftOver = amounts;
  for (const storehouse of storehousesOnIsland(state, data, islandId)) {
    if (isNothing(leftOver)) {
      break;
    }
    leftOver = storeInBuilding(storehouse, leftOver, data);
  }
  return leftOver;
}
