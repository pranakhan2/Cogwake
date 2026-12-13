// The lines the rails follow across one tile of track, as points with the
// direction of the rails and the height of the formation (the graded ground
// the ballast lies on) at each. They follow the same curves the trains run
// on (railPointInTile from the railway rules), and the same heights: level
// at the tile centre, halfway to the neighbour's level at each edge, straight
// in between, so a train always sits on the rails it is drawn over.
//
// A straight or curve has one run; a junction has its straight run and a
// diverging curve from the branch edge to each end of the straight (trains
// may take the branch either way); a buffer stop runs on a little past the
// tile centre to the stop.

import type { TileCoordinate } from '../../../simulation';
import type { TileEdge } from '../../../simulation/railway';
import { railPointInTile } from '../../../simulation/railway/trackCurves';
import { heightOfLevel } from '../../world/levelHeights';
import { neighbourAcross, oppositeOf, type DrawnTrackPiece } from './drawnTrackPieces';

export interface RailPoint {
  readonly x: number;
  readonly z: number;
  /** Unit vector along the rails, in the direction of the run. */
  readonly headingX: number;
  readonly headingZ: number;
  /** Height of the formation under this point. */
  readonly height: number;
}

export type RailRunRole = 'main' | 'diverging';

export interface RailRun {
  readonly points: readonly RailPoint[];
  readonly role: RailRunRole;
  /** Length along the rails, in tiles. */
  readonly lengthTiles: number;
}

/** A buffer stop stands this far past the tile centre. */
export const bufferStopAlongTiles = 0.3;
const pointsPerStraight = 3;
const pointsPerCurve = 9;

export function railRunsOf(piece: DrawnTrackPiece): RailRun[] {
  const [first, second, third] = piece.edges;
  switch (piece.shape) {
    case 'straight':
    case 'curve':
      return first !== undefined && second !== undefined ? [runBetweenEdges(piece, first, second, 'main')] : [];
    case 'junction':
      return first !== undefined && second !== undefined && third !== undefined ? junctionRuns(piece, [first, second, third]) : [];
    case 'bufferStop':
      return first !== undefined ? [runToBufferStop(piece, first)] : [];
    case 'lone':
      return [runAcrossLoneTile(piece)];
  }
}

/** The two edges of a junction's straight, then its branch edge. */
export function junctionEdges(edges: readonly [TileEdge, TileEdge, TileEdge]): { straight: [TileEdge, TileEdge]; branch: TileEdge } {
  const [first, second, third] = edges;
  if (second === oppositeOf(first)) {
    return { straight: [first, second], branch: third };
  }
  if (third === oppositeOf(first)) {
    return { straight: [first, third], branch: second };
  }
  return { straight: [second, third], branch: first };
}

/** The straight, and the side rail curving off it towards the edge both ways share (both ends when that is not known). */
function junctionRuns(piece: DrawnTrackPiece, edges: readonly [TileEdge, TileEdge, TileEdge]): RailRun[] {
  const { straight, branch } = junctionEdges(edges);
  const sideEnds = piece.junctionSharedEdge !== null && straight.includes(piece.junctionSharedEdge) ? [piece.junctionSharedEdge] : straight;
  return [runBetweenEdges(piece, straight[0], straight[1], 'main'), ...sideEnds.map((end) => runBetweenEdges(piece, branch, end, 'diverging'))];
}

function runBetweenEdges(piece: DrawnTrackPiece, entry: TileEdge, exit: TileEdge, role: RailRunRole): RailRun {
  const isStraight = exit === oppositeOf(entry);
  const pointCount = isStraight ? pointsPerStraight : pointsPerCurve;
  const entryNeighbour = neighbourAcross(piece.tile, entry);
  const exitNeighbour = neighbourAcross(piece.tile, exit);
  const points = Array.from({ length: pointCount }, (_unused, index) => {
    const along = -0.5 + index / (pointCount - 1);
    return railPoint(piece.tile, entryNeighbour, exitNeighbour, along, levelAlong(piece, entry, exit, along));
  });
  return { points, role, lengthTiles: isStraight ? 1 : Math.PI / 4 };
}

function runToBufferStop(piece: DrawnTrackPiece, entry: TileEdge): RailRun {
  const entryNeighbour = neighbourAcross(piece.tile, entry);
  const alongs = [-0.5, 0, bufferStopAlongTiles];
  const points = alongs.map((along) => railPoint(piece.tile, entryNeighbour, null, along, levelAlong(piece, entry, null, along)));
  return { points, role: 'main', lengthTiles: 0.5 + bufferStopAlongTiles };
}

function runAcrossLoneTile(piece: DrawnTrackPiece): RailRun {
  const west = neighbourAcross(piece.tile, 'west');
  const east = neighbourAcross(piece.tile, 'east');
  const alongs = [-bufferStopAlongTiles, 0, bufferStopAlongTiles];
  const points = alongs.map((along) => railPoint(piece.tile, west, east, along, piece.railLevel));
  return { points, role: 'main', lengthTiles: bufferStopAlongTiles * 2 };
}

/** Level at the centre, halfway to the neighbour's level at each edge, straight in between. */
function levelAlong(piece: DrawnTrackPiece, entry: TileEdge, exit: TileEdge | null, along: number): number {
  const edgeLevel = (edge: TileEdge | null) =>
    edge === null ? piece.railLevel : (piece.railLevel + (piece.neighbourLevelByEdge[edge] ?? piece.railLevel)) / 2;
  const towardsEdge = along < 0 ? edgeLevel(entry) : edgeLevel(exit);
  return piece.railLevel + (towardsEdge - piece.railLevel) * Math.min(Math.abs(along) * 2, 1);
}

function railPoint(tile: TileCoordinate, entryFrom: TileCoordinate, exitTo: TileCoordinate | null, along: number, level: number): RailPoint {
  const point = railPointInTile(tile, entryFrom, exitTo, along);
  return {
    x: point.position.column,
    z: point.position.row,
    headingX: point.heading.column,
    headingZ: point.heading.row,
    height: heightOfLevel(level),
  };
}

/** Sideways from a point on the rails, to the right of the direction of the run. */
export function sidewaysOf(point: RailPoint): { readonly x: number; readonly z: number } {
  return { x: -point.headingZ, z: point.headingX };
}

/** A point on the run a fraction of its length from the start, blended between its sample points. */
export function pointAlongRun(run: RailRun, fraction: number): RailPoint {
  const scaled = Math.min(Math.max(fraction, 0), 1) * (run.points.length - 1);
  const index = Math.min(Math.floor(scaled), run.points.length - 2);
  const from = run.points[index];
  const to = run.points[index + 1] ?? from;
  if (from === undefined || to === undefined) {
    return { x: 0, z: 0, headingX: 0, headingZ: 1, height: 0 };
  }
  const blend = scaled - index;
  const headingX = from.headingX + (to.headingX - from.headingX) * blend;
  const headingZ = from.headingZ + (to.headingZ - from.headingZ) * blend;
  const headingLength = Math.hypot(headingX, headingZ) || 1;
  return {
    x: from.x + (to.x - from.x) * blend,
    z: from.z + (to.z - from.z) * blend,
    headingX: headingX / headingLength,
    headingZ: headingZ / headingLength,
    height: from.height + (to.height - from.height) * blend,
  };
}
