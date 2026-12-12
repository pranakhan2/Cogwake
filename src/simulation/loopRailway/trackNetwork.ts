// A read-only index of one island's one-way track, built from the tiles and
// the edges trains leave them by: for each tile, the tiles trains may go to
// next (exits) and come from (entries), and so the piece's shape. Tiles are
// numbered in map order (row by row), so everything built on the index is
// deterministic whatever order the track was laid in.

import { tileKey, oppositeEdge, stepFrom, type TileEdge, allTileEdges } from '../railway/tileSteps';
import type { LoopRailway, LoopTrackTile } from './loopRailwayState';

/** A diverge has one way in and two out; a merge two ways in and one out. */
export type LoopPieceShape = 'straight' | 'curve' | 'diverge' | 'merge';

export interface TrackNetwork {
  readonly tiles: readonly LoopTrackTile[];
  readonly indexByKey: ReadonlyMap<string, number>;
  /** Tile indices trains may go to next from each tile. */
  readonly exits: readonly (readonly number[])[];
  /** Tile indices trains may come from into each tile. */
  readonly entries: readonly (readonly number[])[];
}

export function buildNetwork(track: Readonly<Record<string, LoopTrackTile>>): TrackNetwork {
  const tiles = Object.values(track).sort((first, second) => first.tile.row - second.tile.row || first.tile.column - second.tile.column);
  const indexByKey = new Map(tiles.map((trackTile, index) => [tileKey(trackTile.tile), index]));
  const exits: number[][] = tiles.map(() => []);
  const entries: number[][] = tiles.map(() => []);
  tiles.forEach((trackTile, index) => {
    for (const edge of trackTile.exitEdges) {
      const next = indexByKey.get(tileKey(stepFrom(trackTile.tile, edge)));
      if (next !== undefined) {
        exits[index]?.push(next);
        entries[next]?.push(index);
      }
    }
  });
  return { tiles, indexByKey, exits, entries };
}

const networkByTrack = new WeakMap<Readonly<Record<string, LoopTrackTile>>, TrackNetwork>();

/**
 * The index of a track record that is never changed once built (a planned
 * track, or one being checked), kept as long as the record is: previews
 * look at the same records several times.
 */
export function networkOfTrack(track: Readonly<Record<string, LoopTrackTile>>): TrackNetwork {
  const cached = networkByTrack.get(track);
  if (cached !== undefined) {
    return cached;
  }
  const network = buildNetwork(track);
  networkByTrack.set(track, network);
  return network;
}

const networkCache = new WeakMap<LoopRailway, { readonly revision: number; readonly network: TrackNetwork }>();

/** The index of the railway's track in service, kept until the track changes (trackRevision). */
export function networkOf(railway: LoopRailway): TrackNetwork {
  const cached = networkCache.get(railway);
  if (cached !== undefined && cached.revision === railway.trackRevision) {
    return cached.network;
  }
  const network = buildNetwork(railway.track);
  networkCache.set(railway, { revision: railway.trackRevision, network });
  return network;
}

/** The edges of a tile trains come in by. */
export function entryEdgesOf(network: TrackNetwork, index: number): TileEdge[] {
  const here = network.tiles[index]?.tile;
  if (here === undefined) {
    return [];
  }
  return (network.entries[index] ?? [])
    .map((from) => network.tiles[from]?.tile)
    .map((from) => allTileEdges.find((edge) => from !== undefined && tileKey(stepFrom(here, edge)) === tileKey(from)))
    .filter((edge): edge is TileEdge => edge !== undefined);
}

export function exitEdgesOf(network: TrackNetwork, index: number): readonly TileEdge[] {
  return network.tiles[index]?.exitEdges ?? [];
}

/** The piece's shape, or null when its edges make no legal piece (see networkInvariant). */
export function shapeOf(network: TrackNetwork, index: number): LoopPieceShape | null {
  const entryEdges = entryEdgesOf(network, index);
  const exitEdges = exitEdgesOf(network, index);
  if (entryEdges.length === 1 && exitEdges.length === 1) {
    const [entry] = entryEdges;
    const [exit] = exitEdges;
    if (entry === undefined || exit === undefined || entry === exit) {
      return null;
    }
    return exit === oppositeEdge(entry) ? 'straight' : 'curve';
  }
  if (entryEdges.length === 1 && exitEdges.length === 2) {
    return runsStraightThrough(entryEdges, exitEdges) ? 'diverge' : null;
  }
  if (entryEdges.length === 2 && exitEdges.length === 1) {
    return runsStraightThrough(exitEdges, entryEdges) ? 'merge' : null;
  }
  return null;
}

/** A junction is a straight piece with a side track: the one edge's opposite is among the two, and the three edges differ. */
function runsStraightThrough(single: readonly TileEdge[], pair: readonly TileEdge[]): boolean {
  const [one] = single;
  const [first, second] = pair;
  if (one === undefined || first === undefined || second === undefined || first === second || pair.includes(one)) {
    return false;
  }
  return first === oppositeEdge(one) || second === oppositeEdge(one);
}

export function isJunction(network: TrackNetwork, index: number): boolean {
  return (network.exits[index]?.length ?? 0) > 1 || (network.entries[index]?.length ?? 0) > 1;
}

export function indexOfTile(network: TrackNetwork, tile: { readonly column: number; readonly row: number }): number | null {
  return network.indexByKey.get(tileKey(tile)) ?? null;
}
