// What the world needs to know to draw one tile of track: which edges its
// rails reach, the level of its rails and of the track across each of those
// edges (so slopes can be drawn), and what stands on it. Pieces come from a
// laid railway (trackPiecesOf), or from a route that is not laid yet: a
// stretch the builders are working on, or the ghost of a drawn plan.

import type { TileCoordinate } from '../../../simulation';
import { describeLayout, trackPiecesOf, type Railway, type TileEdge, type TrackPiece, type TrackPieceShape, type TrackTile } from '../../../simulation/railway';

export interface DrawnTrackPiece {
  readonly tile: TileCoordinate;
  readonly shape: TrackPieceShape;
  readonly edges: readonly TileEdge[];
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

/** Every piece of a laid railway, ready to draw. */
export function drawnPiecesOfRailway(railway: Railway): DrawnTrackPiece[] {
  const layout = describeLayout(railway);
  return trackPiecesOf(railway).map((piece) => drawnPieceOf(piece, (tile) => layout.trackTileByKey.get(tileKeyOf(tile))?.railLevel ?? null));
}

function drawnPieceOf(piece: TrackPiece, railLevelAt: (tile: TileCoordinate) => number | null): DrawnTrackPiece {
  const neighbourLevelByEdge: Partial<Record<TileEdge, number>> = {};
  for (const edge of piece.connectedEdges) {
    neighbourLevelByEdge[edge] = railLevelAt(neighbourAcross(piece.tile, edge)) ?? piece.railLevel;
  }
  return {
    tile: piece.tile,
    shape: piece.shape,
    edges: piece.connectedEdges,
    railLevel: piece.railLevel,
    neighbourLevelByEdge,
    isBridge: piece.isBridge,
    hasLevelCrossing: piece.hasLevelCrossing,
    isStation: piece.stationId !== null,
  };
}

export interface RouteForDrawing {
  /** In order; consecutive tiles share an edge. May begin or end on laid track, which is not drawn again. */
  readonly routeTiles: readonly TileCoordinate[];
  /** The tiles to draw, with their rail levels. */
  readonly newTiles: readonly TrackTile[];
  /** The rail level of laid track and bare ground the route joins, for slopes into it. */
  readonly levelOutsideRoute: (tile: TileCoordinate) => number;
}

/** The pieces of a route that is not laid yet, each joined to the tiles before and after it on the route. */
export function drawnPiecesOfRoute(route: RouteForDrawing): DrawnTrackPiece[] {
  const newByKey = new Map(route.newTiles.map((trackTile) => [tileKeyOf(trackTile.tile), trackTile]));
  const levelAt = (tile: TileCoordinate) => newByKey.get(tileKeyOf(tile))?.railLevel ?? route.levelOutsideRoute(tile);
  const pieces: DrawnTrackPiece[] = [];
  const drawn = new Set<string>();
  route.routeTiles.forEach((tile, index) => {
    const trackTile = newByKey.get(tileKeyOf(tile));
    if (trackTile === undefined || drawn.has(tileKeyOf(tile))) {
      return;
    }
    drawn.add(tileKeyOf(tile));
    const neighbours = [route.routeTiles[index - 1], route.routeTiles[index + 1]].filter((neighbour): neighbour is TileCoordinate => neighbour !== undefined);
    const edges = [...new Set(neighbours.map((neighbour) => edgeBetween(tile, neighbour)).filter((edge): edge is TileEdge => edge !== null))];
    const neighbourLevelByEdge: Partial<Record<TileEdge, number>> = {};
    for (const edge of edges) {
      neighbourLevelByEdge[edge] = levelAt(neighbourAcross(tile, edge));
    }
    pieces.push({
      tile,
      shape: shapeOfEdges(edges),
      edges,
      railLevel: trackTile.railLevel,
      neighbourLevelByEdge,
      isBridge: trackTile.isBridge,
      hasLevelCrossing: trackTile.hasLevelCrossing,
      isStation: false,
    });
  });
  return pieces;
}

function shapeOfEdges(edges: readonly TileEdge[]): TrackPieceShape {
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
