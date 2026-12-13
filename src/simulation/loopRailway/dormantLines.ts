// Dormant track as lines. Each dormant tile links to at most two
// neighbours, so dormant track falls into lines: a run of tiles from one end
// to the other, or a ring with no ends. Each end of a line is open (its
// rails stop there) or joins track in service. A ring wakes as the island's
// first loop, a line with both ends joined to track in service as a side
// loop; anything else waits for the player to bring it round (waking.ts).

import { stepFrom, tileKey, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { DormantTrackTile, LoopTrackTile } from './loopRailwayState';

export interface DormantLine {
  /** The line's tiles in order from one end to the other; a ring's from any tile round. */
  readonly tiles: readonly TileCoordinate[];
  readonly isRing: boolean;
  /** The track in service each end joins, first end first; null at an open end (and for a ring). */
  readonly firstJoin: TileCoordinate | null;
  readonly lastJoin: TileCoordinate | null;
  /** The tiles at the line's open ends (a lone tile open at both ends is listed twice). */
  readonly openEnds: readonly TileCoordinate[];
  /** True once the builders have laid every tile. */
  readonly isBuilt: boolean;
}

type DormantTrack = Readonly<Record<string, DormantTrackTile>>;
type LiveTrack = Readonly<Record<string, LoopTrackTile>>;

/** The tile across a link. */
export function linkedTile(trackTile: DormantTrackTile, edge: TileEdge): TileCoordinate {
  return stepFrom(trackTile.tile, edge);
}

/** True where a dormant tile has room for another link: an open end. */
export function isOpenEnd(trackTile: DormantTrackTile): boolean {
  return trackTile.links.length < 2;
}

/** The dormant line through a tile; null if it has no dormant track. */
export function dormantLineThrough(dormant: DormantTrack, live: LiveTrack, tile: TileCoordinate): DormantLine | null {
  const start = dormant[tileKey(tile)];
  if (start === undefined) {
    return null;
  }
  const dormantNeighbours = (trackTile: DormantTrackTile) =>
    trackTile.links.map((edge) => dormant[tileKey(linkedTile(trackTile, edge))]).filter((neighbour) => neighbour !== undefined);
  // Walk one way to an end (or all the way round), then back from there.
  const firstEnd = walk(start, null, dormantNeighbours).last;
  const { tiles, isRing } = walk(firstEnd, null, dormantNeighbours);
  const ordered = isRing ? walk(start, null, dormantNeighbours).tiles : tiles;
  const first = ordered[0] ?? start;
  const last = ordered[ordered.length - 1] ?? start;
  const outerLinks = (end: DormantTrackTile, inward: DormantTrackTile | undefined) =>
    end.links.filter((edge) => inward === undefined || tileKey(linkedTile(end, edge)) !== tileKey(inward.tile));
  const firstOuter = isRing ? [] : outerLinks(first, ordered[1]);
  const lastOuter = isRing ? [] : outerLinks(last, ordered[ordered.length - 2]);
  const liveAcross = (end: DormantTrackTile, edge: TileEdge | undefined) => {
    const across = edge === undefined ? undefined : live[tileKey(linkedTile(end, edge))];
    return across === undefined ? null : across.tile;
  };
  // A lone tile is both ends: its first outer link is one end, its second the other.
  const isLone = ordered.length === 1;
  const firstJoin = liveAcross(first, firstOuter[0]);
  const lastJoin = isLone ? liveAcross(first, firstOuter[1]) : liveAcross(last, lastOuter[0]);
  const openEnds: TileCoordinate[] = [];
  if (!isRing) {
    if (firstJoin === null) {
      openEnds.push(first.tile);
    }
    if (lastJoin === null) {
      openEnds.push(last.tile);
    }
  }
  return {
    tiles: ordered.map((trackTile) => trackTile.tile),
    isRing,
    firstJoin: isRing ? null : firstJoin,
    lastJoin: isRing ? null : lastJoin,
    openEnds,
    isBuilt: ordered.every((trackTile) => trackTile.stretchId === null),
  };
}

/** Every dormant line, each once, in map order of their first tiles. */
export function dormantLinesOf(dormant: DormantTrack, live: LiveTrack): DormantLine[] {
  const seen = new Set<string>();
  const lines: DormantLine[] = [];
  for (const key of Object.keys(dormant).sort()) {
    const trackTile = dormant[key];
    if (trackTile === undefined || seen.has(key)) {
      continue;
    }
    const line = dormantLineThrough(dormant, live, trackTile.tile);
    if (line !== null) {
      line.tiles.forEach((tile) => seen.add(tileKey(tile)));
      lines.push(line);
    }
  }
  return lines;
}

/** From `start`, away from `cameFrom`, along dormant neighbours until an end or back round to `start`. */
function walk(
  start: DormantTrackTile,
  cameFrom: DormantTrackTile | null,
  neighboursOf: (trackTile: DormantTrackTile) => DormantTrackTile[],
): { tiles: DormantTrackTile[]; last: DormantTrackTile; isRing: boolean } {
  const tiles = [start];
  const visited = new Set([tileKey(start.tile)]);
  let previous = cameFrom;
  let current = start;
  for (;;) {
    const next = neighboursOf(current).find((neighbour) => previous === null || tileKey(neighbour.tile) !== tileKey(previous.tile));
    if (next === undefined) {
      return { tiles, last: current, isRing: false };
    }
    if (visited.has(tileKey(next.tile))) {
      return { tiles, last: current, isRing: true };
    }
    visited.add(tileKey(next.tile));
    tiles.push(next);
    previous = current;
    current = next;
  }
}
