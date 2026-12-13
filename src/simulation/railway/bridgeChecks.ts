// The bridge rules of docs/GAME_DESIGN.md section 8, "Laying track": track over
// water is a bridge, straight, level from bank to bank, no longer than the
// longest span, with land of the same island at both ends. A bridge's deck
// takes the level of the bank it starts from.

import type { RailwaySettings } from '../../game-data/railway';
import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import { islandOfLand, isWater, type TrackGround } from './trackGround';
import type { BridgeSpan, TrackRefusal } from './trackPlan';
import { edgeTowards } from './tileSteps';

/** Records a refusal against the tile at `routeIndex` of the route being checked. */
export type Refuse = (routeIndex: number, refusal: TrackRefusal) => void;

export function checkBridges(
  ground: TrackGround,
  route: readonly TileCoordinate[],
  islandId: IslandId,
  railLevels: number[],
  settings: RailwaySettings,
  refuse: Refuse,
): BridgeSpan[] {
  const bridges: BridgeSpan[] = [];
  for (const run of waterRuns(ground, route)) {
    const before = route[run.firstIndex - 1];
    const after = route[run.lastIndex + 1];
    const firstWater = route[run.firstIndex] ?? { column: 0, row: 0 };
    if (before === undefined) {
      refuse(run.firstIndex, { reason: 'offTheIsland', tile: firstWater });
      continue;
    }
    const deckLevel = railLevels[run.firstIndex - 1] ?? 0;
    for (let index = run.firstIndex; index <= run.lastIndex; index += 1) {
      railLevels[index] = deckLevel;
    }
    if (after === undefined) {
      refuse(run.lastIndex, { reason: 'bridgeHasNoFarBank', tile: route[run.lastIndex] ?? firstWater });
      continue;
    }
    const bend = firstBendIndex(route, run.firstIndex, run.lastIndex + 1);
    const spanTiles = run.lastIndex - run.firstIndex + 1;
    const afterLevel = railLevels[run.lastIndex + 1] ?? 0;
    if (bend !== null) {
      refuse(bend, { reason: 'bridgeNotStraight', tile: route[bend] ?? firstWater });
    } else if (spanTiles > settings.longestBridgeSpanTiles) {
      const firstTooFar = run.firstIndex + settings.longestBridgeSpanTiles;
      refuse(firstTooFar, {
        reason: 'bridgeTooLong',
        tile: route[firstTooFar] ?? firstWater,
        spanTiles,
        longestSpanTiles: settings.longestBridgeSpanTiles,
      });
    } else if (islandOfLand(ground, after) !== islandId) {
      refuse(run.lastIndex + 1, { reason: 'offTheIsland', tile: after });
    } else if (afterLevel !== deckLevel) {
      refuse(run.lastIndex + 1, { reason: 'bridgeNotLevel', tile: after, fromLevel: deckLevel, toLevel: afterLevel });
    }
    bridges.push({ fromBank: before, toBank: after, spanTiles });
  }
  return bridges;
}

function waterRuns(ground: TrackGround, route: readonly TileCoordinate[]): { firstIndex: number; lastIndex: number }[] {
  const runs: { firstIndex: number; lastIndex: number }[] = [];
  route.forEach((tile, index) => {
    if (!isWater(ground, tile)) {
      return;
    }
    const current = runs[runs.length - 1];
    if (current !== undefined && current.lastIndex === index - 1) {
      current.lastIndex = index;
    } else {
      runs.push({ firstIndex: index, lastIndex: index });
    }
  });
  return runs;
}

/** The first route index from `firstIndex` to `lastIndex` whose step turns away from the step onto `firstIndex`. */
function firstBendIndex(route: readonly TileCoordinate[], firstIndex: number, lastIndex: number): number | null {
  const stepAt = (index: number) => {
    const from = route[index - 1];
    const to = route[index];
    return from === undefined || to === undefined ? null : edgeTowards(from, to);
  };
  const heading = stepAt(firstIndex);
  for (let index = firstIndex + 1; index <= lastIndex; index += 1) {
    if (stepAt(index) !== heading) {
      return index;
    }
  }
  return null;
}
