// A read-only index of one railway's track, built from its ordered tile
// lists: where each tile lies (main line or which branch, and at what index),
// which tiles it is joined to, and what stands on it. Rules and trains look
// track up through this rather than searching the lists every time.

import type { TileCoordinate } from '../world/worldState';
import type { Branch, BranchId, Railway, RailwayStation, TrackTile } from './railwayState';
import { tileKey } from './tileSteps';

export type TrackPlace =
  | { readonly line: 'main'; readonly index: number }
  | { readonly line: 'branch'; readonly branchId: BranchId; readonly index: number };

export interface RailwayLayout {
  readonly railway: Railway;
  readonly trackTileByKey: ReadonlyMap<string, TrackTile>;
  readonly placeByKey: ReadonlyMap<string, TrackPlace>;
  /** The tiles each track tile is joined to by rails. */
  readonly neighboursByKey: ReadonlyMap<string, readonly TileCoordinate[]>;
  readonly branchByJunctionKey: ReadonlyMap<string, Branch>;
  readonly stationByKey: ReadonlyMap<string, RailwayStation>;
}

export function describeLayout(railway: Railway): RailwayLayout {
  const trackTileByKey = new Map<string, TrackTile>();
  const placeByKey = new Map<string, TrackPlace>();
  const neighboursByKey = new Map<string, TileCoordinate[]>();
  const join = (first: TileCoordinate, second: TileCoordinate) => {
    neighboursOf(neighboursByKey, first).push(second);
    neighboursOf(neighboursByKey, second).push(first);
  };
  const mainTiles = railway.mainLine.tiles;
  mainTiles.forEach((trackTile, index) => {
    trackTileByKey.set(tileKey(trackTile.tile), trackTile);
    placeByKey.set(tileKey(trackTile.tile), { line: 'main', index });
    neighboursOf(neighboursByKey, trackTile.tile);
    const previous = mainTiles[index - 1];
    if (previous !== undefined) {
      join(previous.tile, trackTile.tile);
    }
  });
  const first = mainTiles[0];
  const last = mainTiles[mainTiles.length - 1];
  if (railway.mainLine.isLoop && first !== undefined && last !== undefined && mainTiles.length > 2) {
    join(last.tile, first.tile);
  }
  const branchByJunctionKey = new Map<string, Branch>();
  for (const branch of Object.values(railway.branches)) {
    branchByJunctionKey.set(tileKey(branch.junctionTile), branch);
    branch.tiles.forEach((trackTile, index) => {
      trackTileByKey.set(tileKey(trackTile.tile), trackTile);
      placeByKey.set(tileKey(trackTile.tile), { line: 'branch', branchId: branch.id, index });
      join(index === 0 ? branch.junctionTile : (branch.tiles[index - 1]?.tile ?? branch.junctionTile), trackTile.tile);
    });
  }
  const stationByKey = new Map<string, RailwayStation>();
  for (const station of Object.values(railway.stations)) {
    stationByKey.set(tileKey(station.tile), station);
  }
  return { railway, trackTileByKey, placeByKey, neighboursByKey, branchByJunctionKey, stationByKey };
}

function neighboursOf(neighboursByKey: Map<string, TileCoordinate[]>, tile: TileCoordinate): TileCoordinate[] {
  const existing = neighboursByKey.get(tileKey(tile));
  if (existing !== undefined) {
    return existing;
  }
  const created: TileCoordinate[] = [];
  neighboursByKey.set(tileKey(tile), created);
  return created;
}

export function trackNeighbours(layout: RailwayLayout, tile: TileCoordinate): readonly TileCoordinate[] {
  return layout.neighboursByKey.get(tileKey(tile)) ?? [];
}

export function hasTrack(layout: RailwayLayout, tile: TileCoordinate): boolean {
  return layout.trackTileByKey.has(tileKey(tile));
}

/** The main line's two end tiles while it is open; none on a loop or an empty railway. */
export function mainLineEnds(railway: Railway): TileCoordinate[] {
  const tiles = railway.mainLine.tiles;
  const first = tiles[0];
  const last = tiles[tiles.length - 1];
  if (railway.mainLine.isLoop || first === undefined || last === undefined) {
    return [];
  }
  return tiles.length === 1 ? [first.tile] : [first.tile, last.tile];
}

/** Every track tile of the railway: main line, then each branch. */
export function allTrackTiles(railway: Railway): TrackTile[] {
  return [...railway.mainLine.tiles, ...Object.values(railway.branches).flatMap((branch) => branch.tiles)];
}

/** The tiles of a branch from its junction to its buffer stop, the junction first. */
export function branchPathFromJunction(branch: Branch): TileCoordinate[] {
  return [branch.junctionTile, ...branch.tiles.map((trackTile) => trackTile.tile)];
}

/** The neighbour of a main-line tile that lies downstream, the way trains run, or null at an open end. */
export function downstreamMainNeighbour(railway: Railway, index: number): TileCoordinate | null {
  const tiles = railway.mainLine.tiles;
  const step = railway.mainLineDirection === 'alongTileOrder' ? 1 : -1;
  let nextIndex = index + step;
  if (railway.mainLine.isLoop) {
    nextIndex = (nextIndex + tiles.length) % tiles.length;
  }
  return tiles[nextIndex]?.tile ?? null;
}

export function upstreamMainNeighbour(railway: Railway, index: number): TileCoordinate | null {
  const tiles = railway.mainLine.tiles;
  const step = railway.mainLineDirection === 'alongTileOrder' ? -1 : 1;
  let nextIndex = index + step;
  if (railway.mainLine.isLoop) {
    nextIndex = (nextIndex + tiles.length) % tiles.length;
  }
  return tiles[nextIndex]?.tile ?? null;
}
