// The demolishBuilding command.
//
// Rules: a harbour at either end of a sea route must have its route removed
// first. An island
// always keeps at least one storehouse, so the player can never be left
// unable to pay for anything. Demolition refunds the full construction cost
// and the building's stored goods into the island's remaining storehouses,
// piling above their limit rather than losing anything. Demolishing a
// construction site refunds its full cost the same way and lets its builders go.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import { storehousesOnIsland, storeOnIsland } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { moveAllResidentsOut } from '../population/housing';
import { releaseWorkersFromWorkplace } from '../population/releaseWorkersFromWorkplace';
import { seaRoutesUsingHarbour } from '../shipping/seaRouteQueries';
import { tileAt } from '../world/tileMap';
import { type CommandResult, type DemolishBuildingCommand, type Refusal, refusedWith, succeeded } from './commandTypes';

export function demolishBuilding(state: GameState, data: GameData, command: DemolishBuildingCommand): CommandResult {
  const building = state.buildings[command.buildingId];
  if (building === undefined) {
    return refusedWith({ reason: 'buildingNotFound' });
  }
  const refusal = findDemolitionRefusal(state, data, building);
  if (refusal !== null) {
    return refusedWith(refusal);
  }
  moveAllResidentsOut(state, building);
  releaseWorkersFromWorkplace(state, building);
  removeFromMap(state, building);
  refundToIsland(state, data, building);
  return succeeded();
}

/** Why this building may not come down; null when it may. */
export function findDemolitionRefusal(state: GameState, data: GameData, building: Building): Refusal | null {
  if (seaRoutesUsingHarbour(state, building.id).length > 0) {
    return { reason: 'harbourServesSeaRoute' };
  }
  const isStorehouse = data.buildings[building.kind].isStorehouse && isComplete(building);
  if (isStorehouse && storehousesOnIsland(state, data, building.islandId).length === 1) {
    return { reason: 'lastStorehouseOnIsland' };
  }
  return null;
}

function removeFromMap(state: GameState, building: Building): void {
  const tile = tileAt(state.map, building.tile);
  if (tile !== null) {
    tile.buildingId = null;
  }
  delete state.buildings[building.id];
}

/** What demolishing gives back: the whole construction cost (of the kind it is being rebuilt as, if it is) and every good held inside. */
export function demolitionRefund(data: GameData, building: Building): ResourceAmounts {
  const paidForKind = building.rebuild?.toKind ?? building.kind;
  return addAmounts(data.buildings[paidForKind].constructionCost, building.storage);
}

function refundToIsland(state: GameState, data: GameData, building: Building): void {
  storeOnIsland(state, data, building.islandId, demolitionRefund(data, building));
}
