// The piece of track on each tile, worked out from which tile edges its
// rails reach. This is what the 3D world draws and what station and branch
// rules check:
// - straight: two opposite edges; curve: two neighbouring edges;
// - junction: a straight with a branch leaving from one side (three edges),
//   which trains may take in either direction, so a train can run up a branch
//   and come back out still heading the same way round the main line;
// - buffer stop: one edge, the end of an open line or of a branch;
// - lone: a single tile of track joined to nothing.

import type { TileCoordinate } from '../world/worldState';
import { describeLayout, type RailwayLayout, type TrackPlace, trackNeighbours } from './railwayLayout';
import type { Railway, RailwayStationId } from './railwayState';
import { edgeTowards, oppositeEdge, tileKey, type TileEdge } from './tileSteps';

export type TrackPieceShape = 'straight' | 'curve' | 'junction' | 'bufferStop' | 'lone';

export interface TrackPiece {
  readonly tile: TileCoordinate;
  readonly shape: TrackPieceShape;
  readonly connectedEdges: readonly TileEdge[];
  readonly railLevel: number;
  readonly isBridge: boolean;
  readonly hasLevelCrossing: boolean;
  readonly stationId: RailwayStationId | null;
  readonly place: TrackPlace;
}

export function shapeForEdges(edges: readonly TileEdge[]): TrackPieceShape {
  switch (edges.length) {
    case 0:
      return 'lone';
    case 1:
      return 'bufferStop';
    case 2:
      return edges[0] !== undefined && edges[1] === oppositeEdge(edges[0]) ? 'straight' : 'curve';
    default:
      return 'junction';
  }
}

/** The piece on a track tile, or null if the railway has no track there. */
export function trackPieceAt(layout: RailwayLayout, tile: TileCoordinate): TrackPiece | null {
  const trackTile = layout.trackTileByKey.get(tileKey(tile));
  const place = layout.placeByKey.get(tileKey(tile));
  if (trackTile === undefined || place === undefined) {
    return null;
  }
  const connectedEdges = trackNeighbours(layout, tile)
    .map((neighbour) => edgeTowards(tile, neighbour))
    .filter((edge): edge is TileEdge => edge !== null);
  return {
    tile: trackTile.tile,
    shape: shapeForEdges(connectedEdges),
    connectedEdges,
    railLevel: trackTile.railLevel,
    isBridge: trackTile.isBridge,
    hasLevelCrossing: trackTile.hasLevelCrossing,
    stationId: layout.stationByKey.get(tileKey(tile))?.id ?? null,
    place,
  };
}

/** Every piece of the railway, main line first in order, then each branch from its junction outwards. */
export function trackPiecesOf(railway: Railway): TrackPiece[] {
  const layout = describeLayout(railway);
  return [...layout.trackTileByKey.values()]
    .map((trackTile) => trackPieceAt(layout, trackTile.tile))
    .filter((piece): piece is TrackPiece => piece !== null);
}

/** Straight track, or a buffer stop (which runs straight into the end of the line). Stations need one. */
export function isStraightRun(shape: TrackPieceShape): boolean {
  return shape === 'straight' || shape === 'bufferStop';
}
