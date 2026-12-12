// How the scripted player drags a branch: as a human would, from a plain
// straight tile of the main line, out at right angles, round obstacles, to
// where the branch is wanted.

import {
  allTrackTiles,
  chebyshevDistanceTiles,
  describeLayout,
  type Railway,
  type TileCoordinate,
  tileAt,
  trackPieceAt,
} from '../../src/simulation';
import type { PlaythroughGame } from './playthroughGame';
import { tileKeyOf } from './siteFinding';

const edgeSteps = [{ column: 1, row: 0 }, { column: -1, row: 0 }, { column: 0, row: 1 }, { column: 0, row: -1 }];

/** Main-line tiles nearest the target that the player tries a branch from. */
const junctionsTried = 12;

/** How near the target a branch must end, and how short and long it may be, in tiles. */
export interface BranchLengths {
  readonly withinTiles: number;
  readonly shortestTiles: number;
  readonly longestTiles: number;
  /** False lets the branch run right beside other track, as a last resort when no better drag exists. */
  readonly keepsApartFromTrack: boolean;
}

/**
 * A branch as the player would drag it: from a plain straight main-line tile
 * (no station, crossing or bridge), stepping out at right angles, then by the
 * fewest steps over free land a train could climb, to a tile within
 * `withinTiles` of `target`. Null if no such drag exists.
 */
export function branchDragTowards(
  game: PlaythroughGame,
  railway: Railway,
  target: TileCoordinate,
  lengths: BranchLengths,
  avoidTileKeys: ReadonlySet<string>,
): TileCoordinate[] | null {
  const layout = describeLayout(railway);
  const trackKeys = new Set(allTrackTiles(railway).map((trackTile) => tileKeyOf(trackTile.tile)));
  const mainTiles = railway.mainLine.tiles.map((trackTile) => trackTile.tile);
  const runsAcross = (index: number) => {
    const before = mainTiles[index - 1] ?? mainTiles[mainTiles.length - 1];
    const after = mainTiles[index + 1] ?? mainTiles[0];
    return before !== undefined && after !== undefined && before.row === after.row;
  };
  const junctions = mainTiles
    .map((tile, index) => ({ tile, across: runsAcross(index) }))
    .filter(({ tile }) => {
      const piece = trackPieceAt(layout, tile);
      return piece !== null && piece.shape === 'straight' && piece.stationId === null && !piece.isBridge && !piece.hasLevelCrossing;
    })
    .sort((first, second) => chebyshevDistanceTiles(first.tile, target) - chebyshevDistanceTiles(second.tile, target));
  for (const { tile: junction, across } of junctions.slice(0, junctionsTried)) {
    const outwards = across ? [{ column: 0, row: -1 }, { column: 0, row: 1 }] : [{ column: -1, row: 0 }, { column: 1, row: 0 }];
    for (const direction of outwards) {
      const first = { column: junction.column + direction.column, row: junction.row + direction.row };
      const path = freePathTo(game, { trackKeys, avoidTileKeys }, junction, first, target, lengths);
      if (path !== null) {
        return [junction, ...path];
      }
    }
  }
  return null;
}

/**
 * Breadth-first over free land from `start`, never right beside other track
 * (that would hem in the stations and buildings between), nor back next to
 * the junction; the path from start to a tile near the target.
 */
function freePathTo(
  game: PlaythroughGame,
  { trackKeys, avoidTileKeys }: { readonly trackKeys: ReadonlySet<string>; readonly avoidTileKeys: ReadonlySet<string> },
  junction: TileCoordinate,
  start: TileCoordinate,
  target: TileCoordinate,
  { withinTiles, shortestTiles, longestTiles, keepsApartFromTrack }: BranchLengths,
): TileCoordinate[] | null {
  const islandId = game.homeIsland().id;
  const reserved = new Set([...Object.values(game.state.roads.tilesByKey).map((road) => tileKeyOf(road.tile))]);
  const isFree = (tile: TileCoordinate) => {
    const mapTile = tileAt(game.state.map, tile);
    const key = tileKeyOf(tile);
    return mapTile !== null && mapTile.islandId === islandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && !trackKeys.has(key) && !avoidTileKeys.has(key) && !reserved.has(key);
  };
  const junctionKey = tileKeyOf(junction);
  const besideOtherTrack = (tile: TileCoordinate) =>
    keepsApartFromTrack &&
    edgeSteps.some((step) => {
      const key = tileKeyOf({ column: tile.column + step.column, row: tile.row + step.row });
      return key !== junctionKey && trackKeys.has(key);
    });
  if (!isFree(start)) {
    return null;
  }
  const level = (tile: TileCoordinate) => game.state.heights.levels[tile.row * game.state.heights.widthTiles + tile.column] ?? 0;
  const cameFrom = new Map<string, TileCoordinate | null>([[tileKeyOf(start), null]]);
  const queue: { tile: TileCoordinate; length: number }[] = [{ tile: start, length: 1 }];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    if (chebyshevDistanceTiles(next.tile, target) <= withinTiles && next.length >= shortestTiles) {
      const path: TileCoordinate[] = [];
      for (let at: TileCoordinate | null | undefined = next.tile; at !== null && at !== undefined; at = cameFrom.get(tileKeyOf(at))) {
        path.unshift(at);
      }
      return path;
    }
    if (next.length >= longestTiles) {
      continue;
    }
    for (const step of edgeSteps) {
      const neighbour = { column: next.tile.column + step.column, row: next.tile.row + step.row };
      const nearMainLine = next.length < 2 && chebyshevDistanceTiles(neighbour, junction) <= 1;
      if (cameFrom.has(tileKeyOf(neighbour)) || nearMainLine || !isFree(neighbour) || besideOtherTrack(neighbour) || Math.abs(level(neighbour) - level(next.tile)) > 1) {
        continue;
      }
      cameFrom.set(tileKeyOf(neighbour), next.tile);
      queue.push({ tile: neighbour, length: next.length + 1 });
    }
  }
  return null;
}
