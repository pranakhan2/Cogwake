// Whether a building can be paid for, and what is missing, using the
// simulation's own payment rule (findConstructionPayer): a building is paid
// from its own island's storehouses, except a harbour, which any one island
// may pay for. The shortfall is the one the simulation would report.

import type { BuildingKind, GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import { findConstructionPayer, type GameState, type IslandId } from '../../simulation';
import { joinAsSentence } from './names';

export interface MissingResource {
  readonly resource: ResourceKind;
  readonly amount: number;
}

/** Empty when the building is affordable for that island; otherwise what is still needed. */
export function missingForConstruction(
  state: GameState,
  data: GameData,
  buildingKind: BuildingKind,
  islandId: IslandId,
): MissingResource[] {
  const payer = findConstructionPayer(state, data, buildingKind, islandId);
  return payer.canPay ? [] : amountsAsList(payer.shortfall, data);
}

/** The island that would pay for the building, or null if none can yet. */
export function payingIslandFor(
  state: GameState,
  data: GameData,
  buildingKind: BuildingKind,
  islandId: IslandId,
): IslandId | null {
  const payer = findConstructionPayer(state, data, buildingKind, islandId);
  return payer.canPay ? payer.payingIslandId : null;
}

/** "12 wood and 5 stone", for refusal toasts and greyed-out build cards. */
export function describeAmounts(amounts: readonly MissingResource[], data: GameData): string {
  return joinAsSentence(
    amounts.map(({ resource, amount }) => `${amount} ${data.resources[resource].displayName.toLowerCase()}`),
  );
}

export function amountsAsList(amounts: ResourceAmounts, data: GameData): MissingResource[] {
  return data.resourceKinds
    .map((resource) => ({ resource, amount: Math.ceil(amounts[resource] ?? 0) }))
    .filter((entry) => entry.amount > 0);
}

/** "wood, food and stone", lower case, for sentences about goods. */
export function describeResources(resources: readonly ResourceKind[], data: GameData): string {
  return joinAsSentence(resources.map((resource) => data.resources[resource].displayName.toLowerCase()));
}
