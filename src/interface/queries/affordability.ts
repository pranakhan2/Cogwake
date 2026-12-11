// Whether the island being viewed can pay for a building, and what it lacks.
//
// Mirrors the simulation's construction payment rule (GAME_DESIGN section 13):
// a building is paid from its own island's storehouses, except a harbour,
// which any one island may pay for. The simulation's own check runs again
// when the building is placed, so a mismatch here could only mislabel a card.

import type { BuildingKind, GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import { islandStorageTotals, type GameState, type IslandId } from '../../simulation';

export interface MissingResource {
  readonly resource: ResourceKind;
  readonly amount: number;
}

/** Empty when the building is affordable; otherwise what the viewed island still needs. */
export function missingForConstruction(
  state: GameState,
  data: GameData,
  buildingKind: BuildingKind,
  islandId: IslandId,
): MissingResource[] {
  const cost = data.buildings[buildingKind].constructionCost;
  if (buildingKind === 'harbour' && Object.keys(state.islands).some((anyIsland) => canCover(state, data, anyIsland, cost))) {
    return [];
  }
  return shortfall(islandStorageTotals(state, data, islandId), cost, data);
}

function canCover(state: GameState, data: GameData, islandId: IslandId, cost: ResourceAmounts): boolean {
  return shortfall(islandStorageTotals(state, data, islandId), cost, data).length === 0;
}

function shortfall(available: ResourceAmounts, cost: ResourceAmounts, data: GameData): MissingResource[] {
  return data.resourceKinds
    .map((resource) => ({ resource, amount: Math.ceil((cost[resource] ?? 0) - (available[resource] ?? 0)) }))
    .filter((missing) => missing.amount > 0);
}

/** "12 wood and 5 stone", for refusal toasts and greyed-out build cards. */
export function describeAmounts(amounts: readonly MissingResource[], data: GameData): string {
  const parts = amounts.map(({ resource, amount }) => `${amount} ${data.resources[resource].displayName.toLowerCase()}`);
  if (parts.length <= 1) {
    return parts.join('');
  }
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export function amountsAsList(amounts: ResourceAmounts, data: GameData): MissingResource[] {
  return data.resourceKinds
    .map((resource) => ({ resource, amount: Math.ceil(amounts[resource] ?? 0) }))
    .filter((entry) => entry.amount > 0);
}
