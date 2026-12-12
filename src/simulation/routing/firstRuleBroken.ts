// The true reason a route cannot reach its target. When the search fails,
// it is run again with the rules bent (climbs too steep, bridges too long or
// not level, track in the way), each bent rule costing far more than any
// detour, so the bent route breaks as few rules as it must. The first rule
// it breaks, walking from the start, is what really stands in the way, and
// where. If even the bent route cannot get there, buildings, the island's
// edge or another island are in the way.

import type { RouteStopReason } from './routeTypes';
import { trackCell, waterCell, type RouteGrid } from './routeGrid';

/** What bending one rule costs in the bent search, in tiles of track or road: more than any detour on the map. */
export const ruleBreakPenaltyTiles = 500;

export interface RouteRules {
  readonly largestClimbLevels: number;
  readonly longestBridgeSpanTiles: number;
  /** Whether a route may pass this track tile, given the tiles before and after it in the route (undefined at its ends). */
  readonly mayPassTrack: (before: number | undefined, track: number, after: number | undefined) => boolean;
}

export interface RuleBroken {
  readonly reason: RouteStopReason;
  readonly tileIndex: number;
}

export function firstRuleBroken(grid: RouteGrid, route: readonly number[], rules: RouteRules): RuleBroken | null {
  const { cells, levels } = grid;
  const levelAt = (index: number) => levels[index] ?? 0;
  for (let step = 0; step < route.length; step += 1) {
    const tile = route[step] ?? 0;
    const before = route[step - 1];
    if (cells[tile] === waterCell) {
      let last = step;
      while (cells[route[last + 1] ?? -1] === waterCell) {
        last += 1;
      }
      const farBank = route[last + 1];
      const span = last - step + 1;
      if (before === undefined || farBank === undefined || span > rules.longestBridgeSpanTiles || levelAt(before) !== levelAt(farBank)) {
        return { reason: 'waterTooWide', tileIndex: tile };
      }
      step = last;
      continue;
    }
    if (cells[tile] === trackCell && !rules.mayPassTrack(before, tile, route[step + 1])) {
      return { reason: 'trackInTheWay', tileIndex: tile };
    }
    if (before !== undefined && cells[before] !== waterCell && Math.abs(levelAt(tile) - levelAt(before)) > rules.largestClimbLevels) {
      return { reason: 'tooSteep', tileIndex: tile };
    }
  }
  return null;
}
