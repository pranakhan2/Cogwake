// Per-island, per-resource totals of the movement log over a recent window
// (the last minute of game time): how much was produced, consumed, shipped in
// and shipped out. A leak shows as goods consumed that were never produced; a
// loop, such as a ship carrying goods there and back, shows as the same
// resource both shipped in and shipped out of one island.

import type { ResourceKind } from '../../game-data';
import type { IslandId } from '../../simulation';
import type { Movement } from './movementTypes';

export interface ResourceFlowTotals {
  produced: number;
  /** Production inputs, meals eaten and construction payments. */
  consumed: number;
  shippedIn: number;
  shippedOut: number;
}

export interface IslandResourceTotals {
  readonly islandId: IslandId;
  readonly resource: ResourceKind;
  readonly totals: ResourceFlowTotals;
  /** The same resource left the island by ship and arrived by ship within the window. */
  readonly isShippedBothWays: boolean;
}

/** Totals of the movements from `firstTick` on, one entry per island and resource that moved, sorted. */
export function totalsPerIslandSince(movements: readonly Movement[], firstTick: number): IslandResourceTotals[] {
  const byIslandAndResource = new Map<string, { islandId: IslandId; resource: ResourceKind; totals: ResourceFlowTotals }>();
  const add = (islandId: IslandId | null | undefined, resource: ResourceKind, field: keyof ResourceFlowTotals, amount: number) => {
    if (islandId === null || islandId === undefined) {
      return;
    }
    const key = `${islandId}|${resource}`;
    const entry = byIslandAndResource.get(key) ?? {
      islandId,
      resource,
      totals: { produced: 0, consumed: 0, shippedIn: 0, shippedOut: 0 },
    };
    entry.totals[field] += amount;
    byIslandAndResource.set(key, entry);
  };
  for (const movement of movements) {
    if (movement.tick < firstTick) {
      continue;
    }
    if (movement.kind === 'produced') {
      add(movement.to?.islandId, movement.resource, 'produced', movement.amount);
    } else if (movement.kind === 'consumed' || movement.kind === 'eaten' || movement.kind === 'paidForConstruction') {
      add(movement.from?.islandId, movement.resource, 'consumed', movement.amount);
    } else if (movement.kind === 'unloaded' && movement.from?.role === 'ship') {
      add(movement.to?.islandId, movement.resource, 'shippedIn', movement.amount);
    } else if (movement.kind === 'loaded' && movement.to?.role === 'ship') {
      add(movement.from?.islandId, movement.resource, 'shippedOut', movement.amount);
    }
  }
  return [...byIslandAndResource.values()]
    .map((entry) => ({ ...entry, isShippedBothWays: entry.totals.shippedIn > 0 && entry.totals.shippedOut > 0 }))
    .sort((first, second) => first.islandId.localeCompare(second.islandId) || first.resource.localeCompare(second.resource));
}
