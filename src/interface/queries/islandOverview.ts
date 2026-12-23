// What the top bar shows about the island being viewed: which island that
// is and what its storehouses hold. Its people are counted in queries/population.

import type { GameData, ResourceKind } from '../../game-data';
import {
  islandStorageTotals,
  startingIslandId,
  storehousesOnIsland,
  unlockedBuildingKinds,
  type GameState,
  type IslandId,
} from '../../simulation';
import type { GameSession } from '../../session';

/** The island the camera is over; the home island until the world view says otherwise. */
export function viewedIslandId(session: GameSession): IslandId {
  return session.interaction.focusedIslandId ?? startingIslandId;
}

export interface StoredResource {
  readonly resource: ResourceKind;
  readonly amount: number;
  /** Every storehouse on the island is full of it, so producers of it stop. */
  readonly isFull: boolean;
}

/**
 * The resources worth showing in the storage bar: wood, stone and food
 * always, and the others once the island holds some or the player can build
 * what makes them, so the bar does not tease goods the player cannot reach yet.
 */
export function storageBarContents(state: GameState, data: GameData, islandId: IslandId): StoredResource[] {
  const totals = islandStorageTotals(state, data, islandId);
  const capacity = islandCapacityPerResource(state, data, islandId);
  const producibleResources = producibleResourceKinds(state, data);
  return data.resourceKinds
    .map((resource) => {
      const amount = Math.floor(totals[resource] ?? 0);
      return { resource, amount, isFull: capacity > 0 && amount >= capacity };
    })
    .filter(({ resource, amount }) => amount > 0 || producibleResources.has(resource));
}

/** How much of each resource the island's storehouses can hold together. */
function islandCapacityPerResource(state: GameState, data: GameData, islandId: IslandId): number {
  return storehousesOnIsland(state, data, islandId).reduce(
    (total, storehouse) => total + data.buildings[storehouse.kind].storageCapacityPerResource,
    0,
  );
}

function producibleResourceKinds(state: GameState, data: GameData): Set<ResourceKind> {
  const alwaysShown: ResourceKind[] = ['wood', 'stone', 'food'];
  const produced = unlockedBuildingKinds(state, data).flatMap((kind) =>
    Object.keys(data.buildings[kind].production?.outputs ?? {}),
  ) as ResourceKind[];
  return new Set([...alwaysShown, ...produced]);
}

export function islandName(state: GameState, islandId: IslandId): string {
  return state.islands[islandId]?.name ?? '';
}
