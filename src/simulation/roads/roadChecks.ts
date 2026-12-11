// The tile-by-tile rules a drawn road must meet (docs/GAME_DESIGN.md section 8,
// "Roads, carts and walking"):
// - new road stays on one island's land, off buildings and off tiles
//   promised to building jobs;
// - neighbouring road tiles differ by at most steepestRoadClimbLevels;
// - over water it is a short bridge: straight, level from bank to bank, no
//   longer than the longest road span, with land of the island at both ends;
// - it crosses track only straight over and at right angles, on a plain
//   straight piece (not a station, bridge, junction or end of track), and
//   never right beside another crossing on the same track.

import type { RoadSettings } from '../../game-data/roads';
import type { IslandId } from '../entityIds';
import { describeLayout } from '../railway/railwayLayout';
import { trackPieceAt, type TrackPiece } from '../railway/trackPieces';
import { areInStraightLine, edgeTowards, sameTile, stepFrom, tileKey } from '../railway/tileSteps';
import { heightLevelAt } from '../terrain/heightField';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { RoadBridge, RoadGround, RoadRefusal } from './roadPlan';
import { roadAt, type RoadNetwork } from './roadState';

export type Refuse = (routeIndex: number, refusal: RoadRefusal) => void;

export function isWaterTile(ground: RoadGround, tile: TileCoordinate): boolean {
  return tileAt(ground.map, tile)?.terrain === 'ocean';
}

export function landIslandOf(ground: RoadGround, tile: TileCoordinate): IslandId | null {
  const mapTile = tileAt(ground.map, tile);
  return mapTile === null || mapTile.terrain === 'ocean' ? null : mapTile.islandId;
}

/** The track piece on a tile of the island's railway, if any. */
export function trackFinder(ground: RoadGround, islandId: IslandId | null): (tile: TileCoordinate) => TrackPiece | null {
  const railway = islandId === null ? undefined : ground.railways[islandId];
  const layout = railway === undefined ? null : describeLayout(railway);
  return (tile) => (layout === null ? null : trackPieceAt(layout, tile));
}

export function checkTiles(
  ground: RoadGround,
  route: readonly TileCoordinate[],
  isNew: readonly boolean[],
  islandId: IslandId | null,
  refuse: Refuse,
): void {
  route.forEach((tile, index) => {
    if (isNew[index] !== true) {
      return;
    }
    const land = landIslandOf(ground, tile);
    if (tileAt(ground.map, tile) === null || (land !== null && land !== islandId)) {
      refuse(index, { reason: 'offTheIsland', tile });
    } else if ((tileAt(ground.map, tile)?.buildingId ?? null) !== null) {
      refuse(index, { reason: 'throughBuilding', tile });
    } else if (ground.reservedTileKeys?.has(tileKey(tile)) === true) {
      refuse(index, { reason: 'tileReserved', tile });
    }
  });
}

/** Road surface levels along the route: existing road, else bridge deck over water, else the ground. */
export function routeLevels(ground: RoadGround, roads: RoadNetwork, route: readonly TileCoordinate[]): number[] {
  const levels: number[] = [];
  route.forEach((tile, index) => {
    const existing = roadAt(roads, tile);
    const deck = isWaterTile(ground, tile) ? (levels[index - 1] ?? 0) : null;
    levels.push(existing?.level ?? deck ?? heightLevelAt(ground.heights, tile));
  });
  return levels;
}

export function checkGradients(
  route: readonly TileCoordinate[],
  levels: readonly number[],
  settings: RoadSettings,
  refuse: Refuse,
): number {
  let steepest = 0;
  route.forEach((tile, index) => {
    const fromLevel = levels[index - 1];
    const toLevel = levels[index] ?? 0;
    if (fromLevel === undefined) {
      return;
    }
    const climb = Math.abs(toLevel - fromLevel);
    steepest = Math.max(steepest, climb);
    if (climb > settings.steepestRoadClimbLevels) {
      refuse(index, { reason: 'tooSteep', tile, fromLevel, toLevel });
    }
  });
  return steepest;
}

export function checkBridges(
  ground: RoadGround,
  route: readonly TileCoordinate[],
  levels: readonly number[],
  isNew: readonly boolean[],
  islandId: IslandId | null,
  settings: RoadSettings,
  refuse: Refuse,
): RoadBridge[] {
  const bridges: RoadBridge[] = [];
  for (const run of waterRuns(ground, route)) {
    const firstWater = route[run.first] ?? { column: 0, row: 0 };
    const before = route[run.first - 1];
    const after = route[run.last + 1];
    const spanTiles = run.last - run.first + 1;
    const hasNewTile = isNew.slice(run.first, run.last + 1).some((flag) => flag);
    if (before === undefined) {
      refuse(run.first, { reason: 'offTheIsland', tile: firstWater });
    } else if (after === undefined) {
      refuse(run.last, { reason: 'bridgeHasNoFarBank', tile: route[run.last] ?? firstWater });
    } else if (hasNewTile) {
      const bend = route.slice(run.first, run.last + 2).findIndex((tile, offset) => {
        const previous = route[run.first + offset - 1];
        return previous !== undefined && edgeTowards(previous, tile) !== edgeTowards(before, firstWater);
      });
      const deckLevel = levels[run.first] ?? 0;
      const farLevel = levels[run.last + 1] ?? 0;
      if (bend >= 0) {
        refuse(run.first + bend, { reason: 'bridgeNotStraight', tile: route[run.first + bend] ?? firstWater });
      } else if (spanTiles > settings.longestRoadBridgeSpanTiles) {
        const tooFar = run.first + settings.longestRoadBridgeSpanTiles;
        refuse(tooFar, { reason: 'bridgeTooLong', tile: route[tooFar] ?? firstWater, spanTiles, longestSpanTiles: settings.longestRoadBridgeSpanTiles });
      } else if (landIslandOf(ground, after) !== islandId) {
        refuse(run.last + 1, { reason: 'offTheIsland', tile: after });
      } else if (farLevel !== deckLevel) {
        refuse(run.last + 1, { reason: 'bridgeNotLevel', tile: after, fromLevel: deckLevel, toLevel: farLevel });
      }
    }
    if (before !== undefined && after !== undefined) {
      bridges.push({ fromBank: before, toBank: after, spanTiles });
    }
  }
  return bridges;
}

function waterRuns(ground: RoadGround, route: readonly TileCoordinate[]): { first: number; last: number }[] {
  const runs: { first: number; last: number }[] = [];
  route.forEach((tile, index) => {
    if (!isWaterTile(ground, tile)) {
      return;
    }
    const current = runs[runs.length - 1];
    if (current !== undefined && current.last === index - 1) {
      current.last = index;
    } else {
      runs.push({ first: index, last: index });
    }
  });
  return runs;
}

/** Checks the new road tiles that lie on track, and returns them: the level crossings to mark. */
export function checkTrackCrossings(
  roads: RoadNetwork,
  route: readonly TileCoordinate[],
  isNew: readonly boolean[],
  trackAt: (tile: TileCoordinate) => TrackPiece | null,
  refuse: Refuse,
): TileCoordinate[] {
  const crossings: TileCoordinate[] = [];
  route.forEach((tile, index) => {
    const piece = isNew[index] === true ? trackAt(tile) : null;
    if (piece === null) {
      return;
    }
    crossings.push(tile);
    const before = route[index - 1];
    const after = route[index + 1];
    const trackRunsAlongRow = piece.connectedEdges.includes('east');
    const roadRunsAlongColumn = before !== undefined && before.column === tile.column;
    if (piece.shape !== 'straight' || piece.stationId !== null || piece.isBridge) {
      refuse(index, { reason: 'trackCrossingNotOnPlainTrack', tile });
    } else if (before === undefined || after === undefined || !areInStraightLine(before, tile, after) || roadRunsAlongColumn !== trackRunsAlongRow) {
      refuse(index, { reason: 'trackCrossingNotSquare', tile });
    } else if (
      piece.connectedEdges.some((edge) => {
        const alongTrack = stepFrom(tile, edge);
        return roadAt(roads, alongTrack) !== null || route.some((other, otherIndex) => otherIndex !== index && isNew[otherIndex] === true && sameTile(other, alongTrack) && trackAt(other) !== null);
      })
    ) {
      refuse(index, { reason: 'trackCrossingNextToCrossing', tile });
    }
  });
  return crossings;
}
