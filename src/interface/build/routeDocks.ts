// Where a route charted from the build dock sets out, and so who pays for
// its vessel: the simulation takes the cost from the stores of the island
// the vessel first sets out from. That is the island in view if it can pay.
// If not, it is another that can, such as home while the player looks at
// the sky island, whose stores hold hardly anything. The card's price, the
// dock the map charts from and the bill all follow this one answer.

import type { GameData, ResourceAmounts, VesselKind } from '../../game-data';
import { berthOf, isUnderConstruction, islandStorageTotals, type Building, type GameState, type IslandId } from '../../simulation';
import { amountsAsList, type MissingResource } from '../queries/affordability';

export interface SettingOut {
  readonly dock: Building;
  /** What the dock's island still lacks to pay for the vessel. */
  readonly missing: readonly MissingResource[];
}

/**
 * The dock on the island in view if its stores can pay, otherwise the first
 * dock elsewhere whose island can. If none can, the one lacking least (the
 * island in view on a tie). Null until the island in view has a dock.
 */
export function whereARouteSetsOut(state: GameState, data: GameData, viewedIslandId: IslandId, vessel: VesselKind): SettingOut | null {
  const inView = finishedDockOn(state, data, viewedIslandId, vessel);
  if (inView === null) {
    return null;
  }
  const elsewhere = finishedDocks(state, data, vessel).filter((dock) => dock.islandId !== viewedIslandId);
  return [inView, ...elsewhere]
    .map((dock) => ({ dock, missing: missingFromStores(state, data, dock.islandId, data.vehicles[vessel].cost) }))
    .reduce((best, choice) => (unitsIn(choice.missing) < unitsIn(best.missing) ? choice : best));
}

/** The first finished dock for the vessel on the island. */
export function finishedDockOn(state: GameState, data: GameData, islandId: IslandId, vessel: VesselKind): Building | null {
  return finishedDocks(state, data, vessel).find((dock) => dock.islandId === islandId) ?? null;
}

export function finishedDocks(state: GameState, data: GameData, vessel: VesselKind): Building[] {
  return Object.values(state.buildings).filter((building) => berthOf(data, building) === vessel && !isUnderConstruction(building));
}

/** What the island's stores lack to cover the cost. */
export function missingFromStores(state: GameState, data: GameData, islandId: IslandId, cost: ResourceAmounts): MissingResource[] {
  const stored = islandStorageTotals(state, data, islandId);
  const shortfall = Object.fromEntries(data.resourceKinds.map((resource) => [resource, Math.max(0, (cost[resource] ?? 0) - (stored[resource] ?? 0))]));
  return amountsAsList(shortfall, data);
}

function unitsIn(missing: readonly MissingResource[]): number {
  return missing.reduce((total, { amount }) => total + amount, 0);
}
