// What the world needs to know to draw one tile of track: which edges its
// rails reach, which way trains run over it, the level of its rails and of
// the track across each of those edges (so slopes can be drawn), and what
// stands on it. Pieces come from a railway's track in service
// (loopTrackPiecesOf), its dormant track (built but not part of a loop yet,
// so with no direction), or from a route that is not laid yet: a stretch
// the builders are working on, or the ghost of a drawn plan.

import type { TileCoordinate } from '../../../simulation';
import { loopTrackPiecesOf, type LoopPieceShape, type LoopRailway, type LoopTrackPiece } from '../../../simulation/loopRailway';
import type { TileEdge } from '../../../simulation/railway';
import type { PlannedTrackTile } from '../../transportWorld';

/**
 * How a piece is drawn. A diverge or merge is drawn as a junction; a
 * buffer stop or lone tile is the open end of dormant track or of a route
 * still being drawn, since all track in service runs in loops.
 */
export type DrawnPieceShape = 'straight' | 'curve' | 'junction' | 'bufferStop' | 'lone';

export interface DrawnTrackPiece {
  readonly tile: TileCoordinate;
  readonly shape: DrawnPieceShape;
  readonly edges: readonly TileEdge[];
  /** At a junction, the edge both its ways share: a diverge's way in, a merge's way out. Null elsewhere. */
  readonly junctionSharedEdge: TileEdge | null;
  /** Which way trains run: the edge they come in by and the edges they leave by. Null where it is not known. */
  readonly travel: { readonly entryEdges: readonly TileEdge[]; readonly exitEdges: readonly TileEdge[] } | null;
  readonly railLevel: number;
  /** The rail level of the track across each connected edge. */
  readonly neighbourLevelByEdge: Readonly<Partial<Record<TileEdge, number>>>;
  readonly isBridge: boolean;
  readonly hasLevelCrossing: boolean;
  readonly isStation: boolean;
}

const stepByEdge: Readonly<Record<TileEdge, TileCoordinate>> = {
  north: { column: 0, row: -1 },
  east: { column: 1, row: 0 },
  south: { column: 0, row: 1 },
  west: { column: -1, row: 0 },
};

const allEdges: readonly TileEdge[] = ['north', 'east', 'south', 'west'];

export function neighbourAcross(tile: TileCoordinate, edge: TileEdge): TileCoordinate {
  return { column: tile.column + stepByEdge[edge].column, row: tile.row + stepByEdge[edge].row };
}

export function edgeStep(edge: TileEdge): TileCoordinate {
  return stepByEdge[edge];
}

export function oppositeOf(edge: TileEdge): TileEdge {
  return allEdges[(allEdges.indexOf(edge) + 2) % 4] ?? edge;
}

/** The edge of `from` that `to` lies across, or null if they are not edge neighbours. */
export function edgeBetween(from: TileCoordinate, to: TileCoordinate): TileEdge | null {
  return allEdges.find((edge) => from.column + stepByEdge[edge].column === to.column && from.row + stepByEdge[edge].row === to.row) ?? null;
}

export function tileKeyOf(tile: TileCoordinate): string {
  return `${tile.column},${tile.row}`;
}

/** Every piece of a railway's track in service, ready to draw. */
export function drawnPiecesOfRailway(railway: LoopRailway): DrawnTrackPiece[] {
  const pieces = loopTrackPiecesOf(railway).filter((piece) => piece.inService);
  const levelByKey = new Map(pieces.map((piece) => [tileKeyOf(piece.tile), piece.railLevel]));
  return pieces.map((piece) => drawnPieceOf(piece, (tile) => levelByKey.get(tileKeyOf(tile)) ?? null));
}

/** Every piece of a railway's dormant track that is built: no direction, and a buffer stop at each open end. */
export function drawnDormantPiecesOf(railway: LoopRailway): DrawnTrackPiece[] {
  const pieces = loopTrackPiecesOf(railway);
  const levelByKey = new Map(pieces.map((piece) => [tileKeyOf(piece.tile), piece.railLevel]));
  return pieces
    .filter((piece) => !piece.inService && piece.stretchId === null)
    .map((piece) => ({ ...drawnPieceOf(piece, (tile) => levelByKey.get(tileKeyOf(tile)) ?? null), shape: shapeOfEdges(piece.connectedEdges), travel: null }));
}

function drawnPieceOf(piece: LoopTrackPiece, railLevelAt: (tile: TileCoordinate) => number | null): DrawnTrackPiece {
  const neighbourLevelByEdge: Partial<Record<TileEdge, number>> = {};
  for (const edge of piece.connectedEdges) {
    neighbourLevelByEdge[edge] = railLevelAt(neighbourAcross(piece.tile, edge)) ?? piece.railLevel;
  }
  return {
    tile: piece.tile,
    shape: drawnShapeOf(piece.shape),
    edges: piece.connectedEdges,
    junctionSharedEdge: piece.shape === 'diverge' ? (piece.entryEdges[0] ?? null) : piece.shape === 'merge' ? (piece.exitEdges[0] ?? null) : null,
    travel: { entryEdges: piece.entryEdges, exitEdges: piece.exitEdges },
    railLevel: piece.railLevel,
    neighbourLevelByEdge,
    isBridge: piece.isBridge,
    hasLevelCrossing: piece.hasLevelCrossing,
    isStation: piece.stationId !== null,
  };
}

function drawnShapeOf(shape: LoopPieceShape | null): DrawnPieceShape {
  switch (shape) {
    case 'straight':
    case 'curve':
      return shape;
    case 'diverge':
    case 'merge':
      return 'junction';
    case null:
      return 'lone';
  }
}

export interface RouteForDrawing {
  /** In order; consecutive tiles share an edge. May begin or end on laid track, which is not drawn again. */
  readonly routeTiles: readonly TileCoordinate[];
  /** The tiles to draw, with their rail levels. */
  readonly newTiles: readonly PlannedTrackTile[];
  /** The rail level of laid track and bare ground the route joins, for slopes into it. */
  readonly levelOutsideRoute: (tile: TileCoordinate) => number;
}

/**
 * The pieces of a route that is not laid yet, each joined to the tiles
 * before and after it on the route, and run the way the route goes. A tile
 * the route passes more than once (a circuit's route that comes back round
 * to its start) is joined to its neighbours at every pass.
 */
export function drawnPiecesOfRoute(route: RouteForDrawing): DrawnTrackPiece[] {
  const newByKey = new Map(route.newTiles.map((trackTile) => [tileKeyOf(trackTile.tile), trackTile]));
  const levelAt = (tile: TileCoordinate) => newByKey.get(tileKeyOf(tile))?.railLevel ?? route.levelOutsideRoute(tile);
  const travelByKey = new Map<string, { tile: TileCoordinate; entryEdges: Set<TileEdge>; exitEdges: Set<TileEdge> }>();
  route.routeTiles.forEach((tile, index) => {
    if (!newByKey.has(tileKeyOf(tile))) {
      return;
    }
    const travel = travelByKey.get(tileKeyOf(tile)) ?? { tile, entryEdges: new Set<TileEdge>(), exitEdges: new Set<TileEdge>() };
    travelByKey.set(tileKeyOf(tile), travel);
    const before = route.routeTiles[index - 1];
    const after = route.routeTiles[index + 1];
    const entry = before === undefined ? null : edgeBetween(tile, before);
    const exit = after === undefined ? null : edgeBetween(tile, after);
    if (entry !== null) {
      travel.entryEdges.add(entry);
    }
    if (exit !== null) {
      travel.exitEdges.add(exit);
    }
  });
  return [...travelByKey.values()].map(({ tile, entryEdges, exitEdges }) => {
    const trackTile = newByKey.get(tileKeyOf(tile));
    const edges = [...new Set([...entryEdges, ...exitEdges])];
    const neighbourLevelByEdge: Partial<Record<TileEdge, number>> = {};
    for (const edge of edges) {
      neighbourLevelByEdge[edge] = levelAt(neighbourAcross(tile, edge));
    }
    return {
      tile,
      shape: shapeOfEdges(edges),
      edges,
      junctionSharedEdge: null,
      travel: { entryEdges: [...entryEdges], exitEdges: [...exitEdges] },
      railLevel: trackTile?.railLevel ?? levelAt(tile),
      neighbourLevelByEdge,
      isBridge: trackTile?.isBridge ?? false,
      hasLevelCrossing: trackTile?.hasLevelCrossing ?? false,
      isStation: false,
    };
  });
}

function shapeOfEdges(edges: readonly TileEdge[]): DrawnPieceShape {
  if (edges.length === 0) {
    return 'lone';
  }
  if (edges.length === 1) {
    return 'bufferStop';
  }
  if (edges.length === 2) {
    return edges[0] !== undefined && edges[1] === oppositeOf(edges[0]) ? 'straight' : 'curve';
  }
  return 'junction';
}
