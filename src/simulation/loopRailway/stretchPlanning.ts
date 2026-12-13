// planStretch: turns a hand-drawn line into the plan the interface draws and
// the player confirms. The line's first tile may be existing track (an open
// end of dormant track, or track in service) and so may its last; or it may
// come back round to its own first tile. Its new tiles are checked tile by
// tile (trackLineChecks); dormant track is joined only at an open end. The
// plan counts length, cost, climbs and bridges, and looks ahead at what the
// line will do once built (waking.ts). Nothing is changed.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts, covers, shortfallBetween } from '../economy/resourceAmounts';
import { islandOfLand, type TrackGround } from '../railway/trackGround';
import { edgeTowards, sameTile, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { addStretchTiles, existingTrackOf } from './dormantJoining';
import { dormantLineThrough } from './dormantLines';
import type { LoopRailway } from './loopRailwayState';
import type { PlannedTrackTile, StretchJoin, StretchPlan, StretchRefusal } from './stretchPlan';
import { checkTrackLine } from './trackLineChecks';
import { wakingContextOf, wakingOutlookOf, type WakingOutlook } from './waking';

export interface StretchPlanningOptions {
  /** What the island's storehouses hold; if given, a plan costing more is refused. */
  readonly availableResources?: ResourceAmounts;
}

export function planStretch(ground: TrackGround, railway: LoopRailway, lineTiles: readonly TileCoordinate[], settings: LoopRailwaySettings, options: StretchPlanningOptions = {}): StretchPlan {
  const islandId = lineTiles.map((tile) => islandOfLand(ground, tile)).find((island) => island !== null) ?? null;
  const firstTile = lineTiles[0] ?? { column: 0, row: 0 };
  if (islandId === null || islandId !== railway.islandId) {
    return refusedPlan(lineTiles, { reason: 'offTheIsland', tile: firstTile });
  }
  const existing = existingTrackOf(railway);
  const lastTile = lineTiles[lineTiles.length - 1] ?? firstTile;
  const startsOnTrack = existing.has(tileKey(firstTile));
  const closesOnItsStart = !startsOnTrack && lineTiles.length > 2 && sameTile(firstTile, lastTile);
  const endsOnTrack = !closesOnItsStart && lineTiles.length > 1 && existing.has(tileKey(lastTile));
  const firstNew = startsOnTrack ? 1 : 0;
  const pastLastNew = lineTiles.length - (endsOnTrack || closesOnItsStart ? 1 : 0);
  const newIndices = lineTiles.map((_tile, index) => index).filter((index) => index >= firstNew && index < pastLastNew);
  if (newIndices.length === 0) {
    return refusedPlan(lineTiles, { reason: 'dragTooShort', tile: firstTile });
  }
  const checked = checkTrackLine(ground, existing, lineTiles, newIndices, islandId, settings);
  const found = [...checked.refusals, ...joinRefusals(railway, lineTiles, startsOnTrack, endsOnTrack)];
  const newTiles = newIndices.map((index): PlannedTrackTile => {
    const tile = lineTiles[index] ?? firstTile;
    const isBridge = checked.isBridge[index] ?? false;
    return { tile, railLevel: checked.railLevels[index] ?? 0, isBridge, hasLevelCrossing: !isBridge && (ground.roadAt?.(tile) ?? null) !== null };
  });
  const cost = costOfTrackTiles(newTiles, settings);
  const refusals = [...found.sort((first, second) => first.lineIndex - second.lineIndex).map((entry) => entry.refusal), ...affordabilityRefusals(cost, options)];
  const joinAt = (tile: TileCoordinate): StretchJoin => ({ tile, isInService: railway.track[tileKey(tile)] !== undefined });
  const isBuildable = refusals.length === 0;
  return {
    islandId,
    lineTiles: [...lineTiles],
    newTiles,
    startsOn: startsOnTrack ? joinAt(firstTile) : null,
    endsOn: endsOnTrack ? joinAt(lastTile) : null,
    lengthTiles: newTiles.length,
    cost,
    steepestClimbLevels: checked.steepestClimbLevels,
    slopeCount: checked.slopeCount,
    bridges: checked.bridges,
    refusals,
    isBuildable,
    outlook: isBuildable ? outlookOnceBuilt(railway, lineTiles, newTiles, settings) : null,
  };
}

export function costOfTrackTiles(tiles: readonly Pick<PlannedTrackTile, 'isBridge'>[], settings: LoopRailwaySettings): ResourceAmounts {
  return tiles.reduce<ResourceAmounts>((total, trackTile) => addAmounts(total, trackTile.isBridge ? settings.track.bridgeCostPerTile : settings.track.trackCostPerTile), {});
}

/** Dormant track is joined only at an open end, by a side its rails do not already use; track in service anywhere (waking judges the junction). */
function joinRefusals(railway: LoopRailway, line: readonly TileCoordinate[], startsOnTrack: boolean, endsOnTrack: boolean): { lineIndex: number; refusal: StretchRefusal }[] {
  const ends = [
    { isJoin: startsOnTrack, lineIndex: 0, neighbour: line[1] },
    { isJoin: endsOnTrack, lineIndex: line.length - 1, neighbour: line[line.length - 2] },
  ];
  const joins = ends.filter((end) => end.isJoin).map((end) => ({ ...end, tile: line[end.lineIndex] ?? { column: 0, row: 0 } }));
  const sameTileTwice = joins.length === 2 && sameTile(joins[0]?.tile, joins[1]?.tile);
  const refusals: { lineIndex: number; refusal: StretchRefusal }[] = [];
  for (const end of joins) {
    const dormant = railway.dormantTrack[tileKey(end.tile)];
    const edge = end.neighbour === undefined ? null : edgeTowards(end.tile, end.neighbour);
    const linksLeft = sameTileTwice ? 0 : 1;
    if (dormant !== undefined && (edge === null || dormant.links.includes(edge) || dormant.links.length > linksLeft)) {
      refusals.push({ lineIndex: end.lineIndex, refusal: { reason: 'cannotJoinHere', tile: end.tile } });
    }
  }
  return refusals;
}

/** What the line the stretch becomes part of will do once every tile of it is built. */
function outlookOnceBuilt(railway: LoopRailway, lineTiles: readonly TileCoordinate[], newTiles: readonly PlannedTrackTile[], settings: LoopRailwaySettings): WakingOutlook | null {
  const dormantTrack = { ...railway.dormantTrack };
  addStretchTiles(dormantTrack, lineTiles, newTiles, null);
  const firstNew = newTiles[0];
  const line = firstNew === undefined ? null : dormantLineThrough(dormantTrack, railway.track, firstNew.tile);
  if (line === null) {
    return null;
  }
  return wakingOutlookOf({ ...wakingContextOf(railway), dormantTrack }, line, newTiles.map((planned) => planned.tile), settings);
}

function affordabilityRefusals(cost: ResourceAmounts, options: StretchPlanningOptions): StretchRefusal[] {
  if (options.availableResources === undefined || covers(options.availableResources, cost)) {
    return [];
  }
  return [{ reason: 'cannotAfford', missingResources: shortfallBetween(options.availableResources, cost) }];
}

function refusedPlan(lineTiles: readonly TileCoordinate[], refusal: StretchRefusal): StretchPlan {
  return {
    islandId: null,
    lineTiles: [...lineTiles],
    newTiles: [],
    startsOn: null,
    endsOn: null,
    lengthTiles: 0,
    cost: {},
    steepestClimbLevels: 0,
    slopeCount: 0,
    bridges: [],
    refusals: [refusal],
    isBuildable: false,
    outlook: null,
  };
}
