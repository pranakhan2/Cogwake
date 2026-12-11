// The tile-by-tile rules a drawn route must meet (docs/RAILWAY_AND_ROADS.md,
// "Laying track"), and the track tiles it would lay:
// - new track stays on the island's land, off buildings and off existing
//   track, and away from tiles promised to building jobs;
// - neighbouring track tiles differ by at most one level (a slope);
// - over water it is a bridge: straight, level from bank to bank, no longer
//   than the longest span, with island land at both ends;
// - it crosses a road only straight and at right angles (a level crossing);
// - it never bends the track under a station, and a loop is long enough to use.

import type { RailwaySettings } from '../../game-data/railway';
import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import { firstRevisitedTile } from './dragCleaning';
import type { RouteAttachment } from './planAttachment';
import { hasTrack, type RailwayLayout, trackNeighbours } from './railwayLayout';
import type { TrackTile } from './railwayState';
import { groundLevel, hasBuilding, islandOfLand, isWater, type TrackGround } from './trackGround';
import { shapeForEdges } from './trackPieces';
import type { BridgeSpan, TrackRefusal } from './trackPlan';
import { edgeTowards, sameTile, tileKey, type TileEdge } from './tileSteps';

export interface CheckedRoute {
  readonly newTiles: TrackTile[];
  readonly railLevels: number[];
  readonly bridges: BridgeSpan[];
  /** Refusals in route order. */
  readonly refusals: TrackRefusal[];
}

interface FoundRefusal {
  readonly routeIndex: number;
  readonly refusal: TrackRefusal;
}

export function checkRoute(
  ground: TrackGround,
  layout: RailwayLayout | null,
  attachment: RouteAttachment,
  islandId: IslandId,
  settings: RailwaySettings,
): CheckedRoute {
  const route = attachment.route;
  const found: FoundRefusal[] = [];
  const refuse = (routeIndex: number, refusal: TrackRefusal) => found.push({ routeIndex, refusal });
  const newIndices = newTileIndices(attachment);
  const railLevels = route.map((tile) => existingLevel(layout, tile) ?? groundLevel(ground, tile));
  const isBridgeAt = route.map((tile) => isWater(ground, tile));
  checkTilesAreFree(ground, layout, route, newIndices, islandId, refuse);
  const bridges = checkBridges(ground, route, islandId, railLevels, settings, refuse);
  checkGradients(route, railLevels, isBridgeAt, settings, refuse);
  checkRoadCrossings(ground, route, newIndices, refuse);
  checkStationsStayStraight(layout, attachment, refuse);
  checkLength(layout, attachment, newIndices.length, settings, refuse);
  const revisited = firstRevisitedTile(route);
  if (revisited !== null) {
    refuse(route.findIndex((tile) => sameTile(tile, revisited)), { reason: 'crossesItself', tile: revisited });
  }
  const newTiles = newIndices.map((index) => ({
    tile: route[index] ?? { column: 0, row: 0 },
    railLevel: railLevels[index] ?? 0,
    isBridge: isBridgeAt[index] ?? false,
    hasLevelCrossing: (ground.roadAt?.(route[index] ?? { column: 0, row: 0 }) ?? null) !== null,
  }));
  const refusals = [...attachment.refusals, ...found.sort((first, second) => first.routeIndex - second.routeIndex).map((entry) => entry.refusal)];
  return { newTiles, railLevels, bridges, refusals };
}

/** Route indices of the tiles that would be newly laid: not the track it starts from, nor the end it joins. */
export function newTileIndices(attachment: RouteAttachment): number[] {
  const firstNew = attachment.startsFrom === null ? 0 : 1;
  const closes = attachment.joinsOnto !== null || attachment.kind === 'firstLoop';
  const lastNew = attachment.route.length - (closes ? 2 : 1);
  const indices: number[] = [];
  for (let index = firstNew; index <= lastNew; index += 1) {
    indices.push(index);
  }
  return indices;
}

function existingLevel(layout: RailwayLayout | null, tile: TileCoordinate): number | null {
  return layout?.trackTileByKey.get(tileKey(tile))?.railLevel ?? null;
}

function checkTilesAreFree(
  ground: TrackGround,
  layout: RailwayLayout | null,
  route: readonly TileCoordinate[],
  newIndices: readonly number[],
  islandId: IslandId,
  refuse: (routeIndex: number, refusal: TrackRefusal) => void,
): void {
  for (const index of newIndices) {
    const tile = route[index];
    if (tile === undefined) {
      continue;
    }
    if (layout !== null && hasTrack(layout, tile)) {
      refuse(index, { reason: 'crossesTrack', tile });
    } else if (!isWater(ground, tile) && islandOfLand(ground, tile) !== islandId) {
      refuse(index, { reason: 'offTheIsland', tile });
    } else if (hasBuilding(ground, tile)) {
      refuse(index, { reason: 'throughBuilding', tile });
    } else if (ground.reservedTileKeys?.has(tileKey(tile)) === true) {
      refuse(index, { reason: 'tileReserved', tile });
    }
  }
}

function checkBridges(
  ground: TrackGround,
  route: readonly TileCoordinate[],
  islandId: IslandId,
  railLevels: number[],
  settings: RailwaySettings,
  refuse: (routeIndex: number, refusal: TrackRefusal) => void,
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

function checkGradients(
  route: readonly TileCoordinate[],
  railLevels: readonly number[],
  isBridgeAt: readonly boolean[],
  settings: RailwaySettings,
  refuse: (routeIndex: number, refusal: TrackRefusal) => void,
): void {
  for (let index = 1; index < route.length; index += 1) {
    const fromLevel = railLevels[index - 1] ?? 0;
    const toLevel = railLevels[index] ?? 0;
    const touchesBridge = isBridgeAt[index - 1] === true || isBridgeAt[index] === true;
    if (!touchesBridge && Math.abs(toLevel - fromLevel) > settings.largestClimbBetweenTrackTilesLevels) {
      refuse(index, { reason: 'tooSteep', tile: route[index] ?? { column: 0, row: 0 }, fromLevel, toLevel });
    }
  }
}

function checkRoadCrossings(
  ground: TrackGround,
  route: readonly TileCoordinate[],
  newIndices: readonly number[],
  refuse: (routeIndex: number, refusal: TrackRefusal) => void,
): void {
  for (const index of newIndices) {
    const tile = route[index];
    const road = tile === undefined ? null : (ground.roadAt?.(tile) ?? null);
    if (tile === undefined || road === null) {
      continue;
    }
    const before = route[index - 1];
    const after = route[index + 1];
    const runsAlongRow = before !== undefined && after !== undefined && before.row === tile.row && after.row === tile.row;
    const runsAlongColumn =
      before !== undefined && after !== undefined && before.column === tile.column && after.column === tile.column;
    const isSquare = (runsAlongRow && road === 'straightAlongColumn') || (runsAlongColumn && road === 'straightAlongRow');
    if (!isSquare) {
      refuse(index, { reason: 'roadCrossingNotSquare', tile });
    }
  }
}

/** Joining new track onto a station at the end of a line must leave its piece straight. */
function checkStationsStayStraight(
  layout: RailwayLayout | null,
  attachment: RouteAttachment,
  refuse: (routeIndex: number, refusal: TrackRefusal) => void,
): void {
  if (layout === null) {
    return;
  }
  const route = attachment.route;
  const joins: { tile: TileCoordinate | null; newNeighbour: TileCoordinate | undefined; routeIndex: number }[] = [
    { tile: attachment.kind === 'newBranch' ? null : attachment.startsFrom, newNeighbour: route[1], routeIndex: 0 },
    { tile: attachment.joinsOnto, newNeighbour: route[route.length - 2], routeIndex: route.length - 1 },
  ];
  for (const join of joins) {
    if (join.tile === null || join.newNeighbour === undefined || !layout.stationByKey.has(tileKey(join.tile))) {
      continue;
    }
    const edges = [...trackNeighbours(layout, join.tile), join.newNeighbour]
      .map((neighbour) => (join.tile === null ? null : edgeTowards(join.tile, neighbour)))
      .filter((edge): edge is TileEdge => edge !== null);
    if (shapeForEdges(edges) !== 'straight') {
      refuse(join.routeIndex, { reason: 'stationNeedsStraightTrack', tile: join.tile });
    }
  }
}

function checkLength(
  layout: RailwayLayout | null,
  attachment: RouteAttachment,
  newTileCount: number,
  settings: RailwaySettings,
  refuse: (routeIndex: number, refusal: TrackRefusal) => void,
): void {
  const firstTile = attachment.route[0] ?? { column: 0, row: 0 };
  const lastIndex = attachment.route.length - 1;
  const lastTile = attachment.route[lastIndex] ?? firstTile;
  const isFirstTrack = attachment.kind === 'firstTrack';
  if (newTileCount === 0 || (isFirstTrack && newTileCount < 2)) {
    refuse(0, { reason: 'dragTooShort', tile: firstTile });
    return;
  }
  const loopLength =
    attachment.kind === 'firstLoop'
      ? newTileCount
      : attachment.kind === 'closeLoop'
        ? (layout?.railway.mainLine.tiles.length ?? 0) + newTileCount
        : null;
  if (loopLength !== null && loopLength < settings.shortestLoopTiles) {
    refuse(lastIndex, { reason: 'loopTooShort', tile: lastTile, lengthTiles: loopLength, shortestTiles: settings.shortestLoopTiles });
  }
}
