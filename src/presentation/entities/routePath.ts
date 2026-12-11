// Smooth paths along a run of edge-adjacent tiles, as track and sea routes
// are laid. Straight runs go through the tile centres; where the path
// turns, the corner is rounded off by a circular arc as wide as the run
// allows: up to a tile in radius where there is room, down to half a tile
// where turns follow one another closely (a staircase), so the rails never
// leave the tiles they are laid on. Arcs never start inside the end tiles,
// so a platform at either end always has straight track along it.
//
// The simulation counts distance in tiles along the route (one per step
// between tile centres). The drawn path is a little shorter, as arcs cut
// corners; `arcDistanceAt` turns a simulation distance into a distance
// along the drawn path, so a train placed by it sits exactly on the rails.

import type { TileCoordinate } from '../../simulation';

export interface PathPoint {
  readonly x: number;
  readonly z: number;
  /** Unit direction of travel towards increasing distance. */
  readonly headingX: number;
  readonly headingZ: number;
}

/** Corners are rounded with at most this radius, in tiles; wide enough for a wagon to take without overhang. */
const largestCurveRadiusTiles = 1;
/** Track keeps straight for this far from the end tiles' centres: half a platform. */
const straightAtEachEndTiles = 0.5;

interface PathPiece {
  /** Where the piece begins and ends, counted in tiles the way the simulation counts. */
  readonly startTileDistance: number;
  readonly endTileDistance: number;
  /** Where the piece begins along the drawn path, and how long it is there. */
  readonly startArcDistance: number;
  readonly arcLength: number;
  /** The point `fraction` (0 to 1) of the way along the piece. */
  pointAt(fraction: number): PathPoint;
}

interface Step {
  readonly column: number;
  readonly row: number;
}

export function pathLengthTiles(tiles: readonly TileCoordinate[]): number {
  return Math.max(tiles.length - 1, 0);
}

export class RoutePath {
  /** Length as the simulation counts it: one per step between tiles. */
  readonly lengthTiles: number;
  /** Length of the drawn path, corners rounded. */
  readonly arcLengthTiles: number;
  private readonly pieces: readonly PathPiece[];

  constructor(private readonly tiles: readonly TileCoordinate[]) {
    this.lengthTiles = pathLengthTiles(tiles);
    this.pieces = buildPieces(tiles);
    const lastPiece = this.pieces[this.pieces.length - 1];
    this.arcLengthTiles = lastPiece === undefined ? 0 : lastPiece.startArcDistance + lastPiece.arcLength;
  }

  /** Turns a distance along the route as the simulation counts it into a distance along the drawn path. */
  arcDistanceAt(tileDistance: number): number {
    const distance = Math.min(Math.max(tileDistance, 0), this.lengthTiles);
    const piece = this.pieces.find((candidate) => distance <= candidate.endTileDistance) ?? this.pieces[this.pieces.length - 1];
    if (piece === undefined) {
      return 0;
    }
    const pieceSpan = piece.endTileDistance - piece.startTileDistance;
    const fraction = pieceSpan === 0 ? 0 : (distance - piece.startTileDistance) / pieceSpan;
    return piece.startArcDistance + fraction * piece.arcLength;
  }

  /** The point a simulation distance along the route. */
  pointAt(tileDistance: number): PathPoint {
    return this.pointAtArcDistance(this.arcDistanceAt(tileDistance));
  }

  /** The point a distance along the drawn path. Beyond either end the path carries straight on. */
  pointAtArcDistance(arcDistance: number): PathPoint {
    const first = this.pieces[0];
    const last = this.pieces[this.pieces.length - 1];
    if (first === undefined || last === undefined) {
      const only = this.tiles[0] ?? { column: 0, row: 0 };
      return { x: only.column, z: only.row, headingX: 0, headingZ: 1 };
    }
    if (arcDistance < 0) {
      return carriedStraightOn(first.pointAt(0), arcDistance);
    }
    if (arcDistance > this.arcLengthTiles) {
      return carriedStraightOn(last.pointAt(1), arcDistance - this.arcLengthTiles);
    }
    const piece = this.pieces.find((candidate) => arcDistance <= candidate.startArcDistance + candidate.arcLength) ?? last;
    const fraction = piece.arcLength === 0 ? 0 : (arcDistance - piece.startArcDistance) / piece.arcLength;
    return piece.pointAt(Math.min(Math.max(fraction, 0), 1));
  }

  /**
   * Points every `stepTiles` (or a little less, to fit evenly) along the drawn
   * path, both ends included. The path can be carried on straight past its
   * ends by the given extensions, as track runs on through a terminus platform.
   */
  sample(stepTiles: number, extendStartTiles = 0, extendEndTiles = 0): PathPoint[] {
    const start = -extendStartTiles;
    const span = this.arcLengthTiles + extendStartTiles + extendEndTiles;
    const stepCount = Math.max(1, Math.ceil(span / stepTiles));
    return Array.from({ length: stepCount + 1 }, (_unused, index) => this.pointAtArcDistance(start + (index / stepCount) * span));
  }
}

function carriedStraightOn(point: PathPoint, distance: number): PathPoint {
  return { ...point, x: point.x + point.headingX * distance, z: point.z + point.headingZ * distance };
}

function stepBetween(from: TileCoordinate, to: TileCoordinate): Step {
  return { column: to.column - from.column, row: to.row - from.row };
}

/** Indices of the tiles where the path changes direction. */
function cornerIndices(tiles: readonly TileCoordinate[]): number[] {
  const corners: number[] = [];
  for (let index = 1; index + 1 < tiles.length; index += 1) {
    const before = tiles[index - 1];
    const here = tiles[index];
    const after = tiles[index + 1];
    if (before === undefined || here === undefined || after === undefined) continue;
    const incoming = stepBetween(before, here);
    const outgoing = stepBetween(here, after);
    if (incoming.column !== outgoing.column || incoming.row !== outgoing.row) {
      corners.push(index);
    }
  }
  return corners;
}

/**
 * How far before and after each corner its arc begins and ends (which, for
 * a quarter turn, is also its radius). Neighbouring corners share the
 * straight run between them; an end of the path keeps its straight stretch.
 */
function cornerReaches(corners: readonly number[], lastIndex: number): number[] {
  return corners.map((corner, order) => {
    const previous = corners[order - 1];
    const next = corners[order + 1];
    const roomBefore = previous === undefined ? corner - straightAtEachEndTiles : (corner - previous) / 2;
    const roomAfter = next === undefined ? lastIndex - corner - straightAtEachEndTiles : (next - corner) / 2;
    return Math.min(largestCurveRadiusTiles, roomBefore, roomAfter);
  });
}

function buildPieces(tiles: readonly TileCoordinate[]): PathPiece[] {
  const lastIndex = tiles.length - 1;
  if (lastIndex < 1) {
    return [];
  }
  const pieces: PathPiece[] = [];
  const addPiece = (startTileDistance: number, endTileDistance: number, arcLength: number, pointAt: (fraction: number) => PathPoint) => {
    const previous = pieces[pieces.length - 1];
    const startArcDistance = previous === undefined ? 0 : previous.startArcDistance + previous.arcLength;
    pieces.push({ startTileDistance, endTileDistance, startArcDistance, arcLength, pointAt });
  };
  const addStraight = (from: number, to: number) => {
    if (to > from) {
      addPiece(from, to, to - from, (fraction) => straightPoint(tiles, from + fraction * (to - from)));
    }
  };
  const corners = cornerIndices(tiles);
  const reaches = cornerReaches(corners, lastIndex);
  let straightFrom = 0;
  corners.forEach((corner, order) => {
    const reach = reaches[order] ?? 0;
    addStraight(straightFrom, corner - reach);
    const arc = cornerArc(tiles, corner, reach);
    addPiece(corner - reach, corner + reach, arc.length, arc.pointAt);
    straightFrom = corner + reach;
  });
  addStraight(straightFrom, lastIndex);
  return pieces;
}

/** The point on the tile-centre polyline `distance` tiles from the start. */
function straightPoint(tiles: readonly TileCoordinate[], distance: number): PathPoint {
  const lastIndex = tiles.length - 1;
  const fromIndex = Math.min(Math.floor(distance), lastIndex - 1);
  const from = tiles[fromIndex] ?? { column: 0, row: 0 };
  const to = tiles[fromIndex + 1] ?? from;
  const step = stepBetween(from, to);
  const along = distance - fromIndex;
  return { x: from.column + step.column * along, z: from.row + step.row * along, headingX: step.column, headingZ: step.row };
}

/**
 * A quarter circle of radius `reach` from `reach` before the corner tile's
 * centre to `reach` after it, its centre on the inside of the turn.
 */
function cornerArc(tiles: readonly TileCoordinate[], corner: number, reach: number): { length: number; pointAt: (fraction: number) => PathPoint } {
  const centreTile = tiles[corner] ?? { column: 0, row: 0 };
  const incoming = stepBetween(tiles[corner - 1] ?? centreTile, centreTile);
  const outgoing = stepBetween(centreTile, tiles[corner + 1] ?? centreTile);
  const pivotX = centreTile.column + (outgoing.column - incoming.column) * reach;
  const pivotZ = centreTile.row + (outgoing.row - incoming.row) * reach;
  return {
    length: (Math.PI / 2) * reach,
    pointAt: (fraction) => {
      const angle = (fraction * Math.PI) / 2;
      return {
        x: pivotX - outgoing.column * reach * Math.cos(angle) + incoming.column * reach * Math.sin(angle),
        z: pivotZ - outgoing.row * reach * Math.cos(angle) + incoming.row * reach * Math.sin(angle),
        headingX: outgoing.column * Math.sin(angle) + incoming.column * Math.cos(angle),
        headingZ: outgoing.row * Math.sin(angle) + incoming.row * Math.cos(angle),
      };
    },
  };
}
