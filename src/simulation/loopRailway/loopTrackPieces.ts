// The piece of track on each tile, for the 3D world to draw: like the old
// railway's trackPiecesOf, but every piece in service is one-way, so it
// says which edges trains come in by and leave by (for travel arrows), and
// junctions are a diverge (one in, two out) or a merge (two in, one out)
// rather than a two-way junction. There are no buffer stops. Dormant pieces
// are listed too, marked as not in service, with no direction: just the
// edges their rails reach.

import { oppositeEdge, tileKey, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailway, LoopStationId, TrackStretchId } from './loopRailwayState';
import { entryEdgesOf, networkOf, shapeOf, type LoopPieceShape } from './trackNetwork';

export interface LoopTrackPiece {
  readonly tile: TileCoordinate;
  /** Null for a dormant open end (or a lone tile), and where the edges make no legal piece, which a sound network never has. */
  readonly shape: LoopPieceShape | null;
  /** Empty on dormant track, which has no direction. */
  readonly entryEdges: readonly TileEdge[];
  /** Straight on first, then a diverge's side. Empty on dormant track. */
  readonly exitEdges: readonly TileEdge[];
  /** Every edge the rails reach, as the old TrackPiece.connectedEdges. */
  readonly connectedEdges: readonly TileEdge[];
  readonly railLevel: number;
  readonly isBridge: boolean;
  readonly hasLevelCrossing: boolean;
  /** The station on it, open or closed. */
  readonly stationId: LoopStationId | null;
  readonly inService: boolean;
  /** For dormant track still being laid: the stretch whose works lay it. */
  readonly stretchId: TrackStretchId | null;
}

/** Track in service in map order, then dormant track in map order. */
export function loopTrackPiecesOf(railway: LoopRailway): LoopTrackPiece[] {
  const network = networkOf(railway);
  const stationByKey = new Map([...Object.values(railway.stations), ...Object.values(railway.closedStations)].map((station) => [tileKey(station.tile), station.id]));
  const inService = network.tiles.map((trackTile, index): LoopTrackPiece => {
    const entryEdges = entryEdgesOf(network, index);
    return {
      tile: trackTile.tile,
      shape: shapeOf(network, index),
      entryEdges,
      exitEdges: trackTile.exitEdges,
      connectedEdges: [...entryEdges, ...trackTile.exitEdges],
      railLevel: trackTile.railLevel,
      isBridge: trackTile.isBridge,
      hasLevelCrossing: trackTile.hasLevelCrossing,
      stationId: stationByKey.get(tileKey(trackTile.tile)) ?? null,
      inService: true,
      stretchId: null,
    };
  });
  const dormant = Object.values(railway.dormantTrack)
    .sort((first, second) => first.tile.row - second.tile.row || first.tile.column - second.tile.column)
    .map(
      (trackTile): LoopTrackPiece => ({
        tile: trackTile.tile,
        shape: plainShapeOf(trackTile.links),
        entryEdges: [],
        exitEdges: [],
        connectedEdges: trackTile.links,
        railLevel: trackTile.railLevel,
        isBridge: trackTile.isBridge,
        hasLevelCrossing: trackTile.hasLevelCrossing,
        stationId: stationByKey.get(tileKey(trackTile.tile)) ?? null,
        inService: false,
        stretchId: trackTile.stretchId,
      }),
    );
  return [...inService, ...dormant];
}

/** Dormant track is plain: straight or a curve between its two links; an open end has no shape. */
function plainShapeOf(links: readonly TileEdge[]): LoopPieceShape | null {
  const [first, second] = links;
  if (first === undefined || second === undefined) {
    return null;
  }
  return second === oppositeEdge(first) ? 'straight' : 'curve';
}
