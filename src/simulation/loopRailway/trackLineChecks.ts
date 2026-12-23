// The tile-by-tile rules a drawn line of new track must meet, as the
// hand-drawn railway always had them: new track stays on the island, off
// buildings, off reserved tiles and off existing track (in service or
// dormant); neighbouring tiles differ by at most a level; bridges are
// straight, level and short (railway/bridgeChecks, reused); roads are
// crossed square-on; every building beside it keeps a side open. Where it may join existing track is the stretch
// planner's business (stretchPlanning).

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { IslandId } from '../entityIds';
import { checkBridges } from '../railway/bridgeChecks';
import { groundLevel, hasBuilding, islandOfLand, isWater, type TrackGround } from '../railway/trackGround';
import type { BridgeSpan, TrackRefusal } from '../railway/trackPlan';
import { allTileEdges, areEdgeNeighbours, stepFrom, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { StretchRefusal } from './stretchPlan';

/** Existing track, in service or dormant, by tileKey: only its rail level matters here. */
export type ExistingTrack = ReadonlyMap<string, { readonly railLevel: number }>;

export interface CheckedLine {
  /** The rail level of every tile of the line, and whether each is a bridge. */
  readonly railLevels: readonly number[];
  readonly isBridge: readonly boolean[];
  readonly bridges: readonly BridgeSpan[];
  readonly steepestClimbLevels: number;
  readonly slopeCount: number;
  /** Each with the index along the line where it was found. */
  readonly refusals: readonly { readonly lineIndex: number; readonly refusal: StretchRefusal }[];
}

/** Checks the line; `newIndices` are the positions along it of tiles to be laid (the rest is existing track it joins). */
export function checkTrackLine(
  ground: TrackGround,
  existing: ExistingTrack,
  line: readonly TileCoordinate[],
  newIndices: readonly number[],
  islandId: IslandId,
  settings: LoopRailwaySettings,
): CheckedLine {
  const found: { lineIndex: number; refusal: StretchRefusal }[] = [];
  const refuse = (lineIndex: number, refusal: StretchRefusal) => found.push({ lineIndex, refusal });
  const railLevels = line.map((tile) => existing.get(tileKey(tile))?.railLevel ?? groundLevel(ground, tile));
  checkStepsJoin(line, refuse);
  checkTilesAreFree(ground, existing, line, newIndices, islandId, refuse);
  const bridges = checkBridges(ground, line, islandId, railLevels, settings.track, (lineIndex, refusal) => refuse(lineIndex, asStretchRefusal(refusal)));
  const isBridge = line.map((tile) => isWater(ground, tile));
  const climbs = checkGradients(line, railLevels, isBridge, settings, refuse);
  checkRoadCrossings(ground, line, newIndices, refuse);
  checkBuildingsStayOpen(ground, existing, line, newIndices, refuse);
  return { railLevels, isBridge, bridges, steepestClimbLevels: climbs.steepest, slopeCount: climbs.slopes, refusals: found };
}

function checkStepsJoin(line: readonly TileCoordinate[], refuse: (index: number, refusal: StretchRefusal) => void): void {
  for (let index = 1; index < line.length; index += 1) {
    const before = line[index - 1];
    const here = line[index];
    if (before !== undefined && here !== undefined && !areEdgeNeighbours(before, here)) {
      refuse(index, { reason: 'notALine', tile: here });
      return;
    }
  }
}

function checkTilesAreFree(
  ground: TrackGround,
  existing: ExistingTrack,
  line: readonly TileCoordinate[],
  newIndices: readonly number[],
  islandId: IslandId,
  refuse: (index: number, refusal: StretchRefusal) => void,
): void {
  const seen = new Set<string>();
  for (const index of newIndices) {
    const tile = line[index];
    if (tile === undefined) {
      continue;
    }
    if (seen.has(tileKey(tile))) {
      refuse(index, { reason: 'crossesItself', tile });
    } else if (existing.has(tileKey(tile))) {
      refuse(index, { reason: 'crossesTrack', tile });
    } else if (!isWater(ground, tile) && islandOfLand(ground, tile) !== islandId) {
      refuse(index, { reason: 'offTheIsland', tile });
    } else if (hasBuilding(ground, tile)) {
      refuse(index, { reason: 'throughBuilding', tile });
    } else if (ground.reservedTileKeys?.has(tileKey(tile)) === true) {
      refuse(index, { reason: 'tileReserved', tile });
    }
    seen.add(tileKey(tile));
  }
}

function checkGradients(
  line: readonly TileCoordinate[],
  railLevels: readonly number[],
  isBridge: readonly boolean[],
  settings: LoopRailwaySettings,
  refuse: (index: number, refusal: StretchRefusal) => void,
): { steepest: number; slopes: number } {
  let steepest = 0;
  let slopes = 0;
  for (let index = 1; index < line.length; index += 1) {
    if (isBridge[index - 1] === true || isBridge[index] === true) {
      continue;
    }
    const fromLevel = railLevels[index - 1] ?? 0;
    const toLevel = railLevels[index] ?? 0;
    const climb = Math.abs(toLevel - fromLevel);
    steepest = Math.max(steepest, climb);
    slopes += climb > 0 ? 1 : 0;
    if (climb > settings.track.largestClimbBetweenTrackTilesLevels) {
      refuse(index, { reason: 'tooSteep', tile: line[index] ?? { column: 0, row: 0 }, fromLevel, toLevel });
    }
  }
  return { steepest, slopes };
}

function checkRoadCrossings(ground: TrackGround, line: readonly TileCoordinate[], newIndices: readonly number[], refuse: (index: number, refusal: StretchRefusal) => void): void {
  for (const index of newIndices) {
    const tile = line[index];
    const road = tile === undefined ? null : (ground.roadAt?.(tile) ?? null);
    const before = line[index - 1];
    const after = line[index + 1];
    if (tile === undefined || road === null) {
      continue;
    }
    const alongRow = before !== undefined && after !== undefined && before.row === tile.row && after.row === tile.row;
    const alongColumn = before !== undefined && after !== undefined && before.column === tile.column && after.column === tile.column;
    if (!((alongRow && road === 'straightAlongColumn') || (alongColumn && road === 'straightAlongRow'))) {
      refuse(index, { reason: 'roadCrossingNotSquare', tile });
    }
  }
}

/** Carts and walkers get into a building only from open land beside it that is not track: the line may not take the last such side. */
function checkBuildingsStayOpen(ground: TrackGround, existing: ExistingTrack, line: readonly TileCoordinate[], newIndices: readonly number[], refuse: (index: number, refusal: StretchRefusal) => void): void {
  const newKeys = new Set(newIndices.map((index) => line[index]).filter((tile) => tile !== undefined).map(tileKey));
  const isOpen = (tile: TileCoordinate) => islandOfLand(ground, tile) !== null && !hasBuilding(ground, tile) && !existing.has(tileKey(tile)) && !newKeys.has(tileKey(tile));
  const sidesOf = (tile: TileCoordinate) => allTileEdges.map((edge) => stepFrom(tile, edge));
  for (const index of newIndices) {
    const tile = line[index];
    if (tile === undefined || hasBuilding(ground, tile)) {
      continue;
    }
    const isWalledIn = (building: TileCoordinate) => hasBuilding(ground, building) && !sidesOf(building).some(isOpen);
    if (sidesOf(tile).some(isWalledIn)) {
      refuse(index, { reason: 'wallsInBuilding', tile });
      return;
    }
  }
}

/** checkBridges reports only tile-rule refusals; anything else would mean the line does not hold together. */
function asStretchRefusal(refusal: TrackRefusal): StretchRefusal {
  switch (refusal.reason) {
    case 'offTheIsland':
    case 'bridgeTooLong':
    case 'bridgeNotStraight':
    case 'bridgeNotLevel':
    case 'bridgeHasNoFarBank':
      return refusal;
    default:
      return { reason: 'notALine', tile: 'tile' in refusal ? refusal.tile : { column: 0, row: 0 } };
  }
}
