// How much of a drawn stretch of track the island can pay for, so the
// interface offers the part that can be built rather than refusing it.

import type { ResourceAmounts } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import { addAmounts, covers } from '../economy/resourceAmounts';
import type { TileCoordinate } from '../world/worldState';
import type { TrackPlan } from './trackPlan';

/**
 * The longest start of the route the island can pay for, ending on plain
 * land (never part-way over a bridge or a level crossing); null if not even
 * the first piece can be paid for.
 */
export function affordableStart(plan: TrackPlan, available: ResourceAmounts, settings: RailwaySettings): TileCoordinate[] | null {
  const firstNewIndex = plan.startsFrom === null ? 0 : 1;
  const fewestNewTiles = plan.startsFrom === null ? 2 : 1;
  let cost: ResourceAmounts = {};
  let lastAffordable: number | null = null;
  for (const [index, trackTile] of plan.newTiles.entries()) {
    cost = addAmounts(cost, trackTile.isBridge ? settings.bridgeCostPerTile : settings.trackCostPerTile);
    if (!covers(available, cost)) {
      break;
    }
    const endsOnPlainLand = !trackTile.isBridge && !trackTile.hasLevelCrossing;
    if (endsOnPlainLand && index + 1 >= fewestNewTiles) {
      lastAffordable = index;
    }
  }
  return lastAffordable === null ? null : plan.routeTiles.slice(0, firstNewIndex + lastAffordable + 1);
}
