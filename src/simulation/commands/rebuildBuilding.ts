// The rebuildBuilding command: turns a finished building into the better kind
// that can stand in its place (a cottage into a townhouse), paid from its
// island's stores. The work is done over time; see economy/rebuilding.

import type { BuildingKind, GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isUnderConstruction } from '../economy/constructionSites';
import { islandStorageTotals, takeFromIslandStorage } from '../economy/islandStorage';
import { beginRebuilding, isBeingRebuilt, rebuildCost } from '../economy/rebuilding';
import { covers, shortfallBetween } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { isBuildingUnlocked } from '../progression/unlocks';
import { type CommandResult, type RebuildBuildingCommand, type Refusal, refused, refusedWith, succeeded } from './commandTypes';

export function rebuildBuilding(state: GameState, data: GameData, command: RebuildBuildingCommand): CommandResult {
  const building = state.buildings[command.buildingId];
  if (building === undefined) {
    return refused('buildingNotFound');
  }
  const refusal = findRebuildRefusal(state, data, building, command.buildingKind);
  if (refusal !== null) {
    return refusedWith(refusal);
  }
  takeFromIslandStorage(state, data, building.islandId, rebuildCost(data, building.kind, command.buildingKind));
  beginRebuilding(data, building, command.buildingKind);
  return succeeded(building.id);
}

/** Why the building may not be rebuilt as this kind now; null when it may. */
export function findRebuildRefusal(state: GameState, data: GameData, building: Building, toKind: BuildingKind): Refusal | null {
  if (data.buildings[toKind].rebuiltFrom !== building.kind || isUnderConstruction(building)) {
    return { reason: 'cannotBeRebuilt' };
  }
  if (isBeingRebuilt(building)) {
    return { reason: 'alreadyBeingRebuilt' };
  }
  if (!isBuildingUnlocked(state, data, toKind)) {
    return { reason: 'buildingLocked' };
  }
  const cost = rebuildCost(data, building.kind, toKind);
  const stored = islandStorageTotals(state, data, building.islandId);
  return covers(stored, cost) ? null : { reason: 'cannotAfford', missingResources: shortfallBetween(stored, cost) };
}
