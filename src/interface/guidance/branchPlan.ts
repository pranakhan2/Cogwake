// The branch the guidance suggests for "Reach farther": from a plain
// straight tile of the main line, out at right angles and over free land a
// train can climb, to within a few tiles of the stretch of shore nearest
// the railway, where the harbour will stand once the branch unlocks it.
// The station at the branch's end then serves the harbour by cart.

import type { BuildingKind, GameData } from '../../game-data';
import {
  allTrackTiles,
  chebyshevDistanceTiles,
  describeLayout,
  findPlacementRefusal,
  tileAt,
  trackPieceAt,
  type GameState,
  type Railway,
  type TileCoordinate,
} from '../../simulation';
import { tileKeyOf, tilesOfIsland } from './buildingSites';
import { homeIslandId } from './islandFacts';

export interface BranchPlan {
  readonly harbourSite: TileCoordinate;
  /** The drag, from the junction tile out to the branch's end. */
  readonly drag: readonly TileCoordinate[];
}

/** The branch ends this close to the harbour site, so the station there serves it by cart. */
const branchEndsWithinTilesOfHarbour = 3;
/** A train runs up a branch only if the whole train fits on it. */
const shortestBranchTiles = 6;
const longestBranchTiles = 24;
/** Main-line tiles nearest the harbour site that a branch is tried from. */
const junctionsTried = 12;

const fourSteps = [
  { column: 1, row: 0 },
  { column: -1, row: 0 },
  { column: 0, row: 1 },
  { column: 0, row: -1 },
] as const;

export function branchPlanFor(state: GameState, data: GameData, railway: Railway, keptClearKeys: ReadonlySet<string>): BranchPlan | null {
  const harbourSite = harbourSiteNear(state, data, railway, keptClearKeys);
  if (harbourSite === null) {
    return null;
  }
  const drag = branchDragTowards(state, railway, harbourSite);
  return drag === null ? null : { harbourSite, drag };
}

/** The shore tile nearest the main line where a harbour could stand once it is unlocked. */
function harbourSiteNear(state: GameState, data: GameData, railway: Railway, keptClearKeys: ReadonlySet<string>): TileCoordinate | null {
  const withHarbourOpen: GameData = { ...data, initiallyUnlockedBuildings: [...data.initiallyUnlockedBuildings, 'harbour' as BuildingKind] };
  const mainTiles = railway.mainLine.tiles.map((trackTile) => trackTile.tile);
  const distanceToLine = (tile: TileCoordinate) => Math.min(...mainTiles.map((mainTile) => chebyshevDistanceTiles(mainTile, tile)));
  const shore = tilesOfIsland(state, homeIslandId).filter((tile) => {
    const refusal = findPlacementRefusal(state, withHarbourOpen, 'harbour', tile);
    return (refusal === null || refusal.reason === 'cannotAfford') && !keptClearKeys.has(tileKeyOf(tile));
  });
  return shore.sort((first, second) => distanceToLine(first) - distanceToLine(second))[0] ?? null;
}

/** From the plain straight main-line tiles nearest the target, the first that has a free way out to it. */
function branchDragTowards(state: GameState, railway: Railway, target: TileCoordinate): TileCoordinate[] | null {
  const layout = describeLayout(railway);
  const blockedKeys = new Set([...allTrackTiles(railway).map((trackTile) => tileKeyOf(trackTile.tile)), tileKeyOf(target)]);
  const mainTiles = railway.mainLine.tiles.map((trackTile) => trackTile.tile);
  const runsAlongRow = (index: number) => {
    const before = mainTiles[index - 1] ?? mainTiles[mainTiles.length - 1];
    const after = mainTiles[index + 1] ?? mainTiles[0];
    return before !== undefined && after !== undefined && before.row === after.row;
  };
  const junctions = mainTiles
    .map((tile, index) => ({ tile, alongRow: runsAlongRow(index) }))
    .filter(({ tile }) => {
      const piece = trackPieceAt(layout, tile);
      return piece !== null && piece.shape === 'straight' && piece.stationId === null && !piece.isBridge && !piece.hasLevelCrossing;
    })
    .sort((first, second) => chebyshevDistanceTiles(first.tile, target) - chebyshevDistanceTiles(second.tile, target));
  for (const { tile: junction, alongRow } of junctions.slice(0, junctionsTried)) {
    const outwards = alongRow ? [{ column: 0, row: -1 }, { column: 0, row: 1 }] : [{ column: -1, row: 0 }, { column: 1, row: 0 }];
    for (const direction of outwards) {
      const first = { column: junction.column + direction.column, row: junction.row + direction.row };
      const path = freePathTo(state, blockedKeys, junction, first, target);
      if (path !== null) {
        return [junction, ...path];
      }
    }
  }
  return null;
}

/** Breadth-first over free land from `start`, never back beside the junction; the path to a tile near the target. */
function freePathTo(state: GameState, blockedKeys: ReadonlySet<string>, junction: TileCoordinate, start: TileCoordinate, target: TileCoordinate): TileCoordinate[] | null {
  const roadKeys = new Set(Object.values(state.roads.tilesByKey).map((road) => tileKeyOf(road.tile)));
  const isFree = (tile: TileCoordinate) => {
    const mapTile = tileAt(state.map, tile);
    const key = tileKeyOf(tile);
    return mapTile !== null && mapTile.islandId === homeIslandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && !blockedKeys.has(key) && !roadKeys.has(key);
  };
  if (!isFree(start)) {
    return null;
  }
  const level = (tile: TileCoordinate) => state.heights.levels[tile.row * state.heights.widthTiles + tile.column] ?? 0;
  const cameFrom = new Map<string, TileCoordinate | null>([[tileKeyOf(start), null]]);
  const queue: { tile: TileCoordinate; length: number }[] = [{ tile: start, length: 1 }];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    if (chebyshevDistanceTiles(next.tile, target) <= branchEndsWithinTilesOfHarbour && next.length >= shortestBranchTiles) {
      return pathTo(next.tile, cameFrom);
    }
    if (next.length >= longestBranchTiles) {
      continue;
    }
    for (const step of fourSteps) {
      const neighbour = { column: next.tile.column + step.column, row: next.tile.row + step.row };
      const besideJunction = next.length < 2 && chebyshevDistanceTiles(neighbour, junction) <= 1;
      if (cameFrom.has(tileKeyOf(neighbour)) || besideJunction || !isFree(neighbour) || Math.abs(level(neighbour) - level(next.tile)) > 1) {
        continue;
      }
      cameFrom.set(tileKeyOf(neighbour), next.tile);
      queue.push({ tile: neighbour, length: next.length + 1 });
    }
  }
  return null;
}

function pathTo(end: TileCoordinate, cameFrom: ReadonlyMap<string, TileCoordinate | null>): TileCoordinate[] {
  const path: TileCoordinate[] = [];
  for (let at: TileCoordinate | null | undefined = end; at !== null && at !== undefined; at = cameFrom.get(tileKeyOf(at))) {
    path.unshift(at);
  }
  return path;
}
