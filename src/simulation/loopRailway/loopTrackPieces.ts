// The piece of track on each tile, for the 3D world to draw: like the old
// railway's trackPiecesOf, but every piece is one-way, so it says which
// edges trains come in by and leave by (for travel arrows), and junctions
// are a diverge (one in, two out) or a merge (two in, one out) rather than
// a two-way junction. There are no buffer stops. Pieces of circuits still
// being built are listed too, as far as builders have laid them, marked as
// not yet in service.

import { oppositeEdge, tileKey, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { builtTileCount } from './circuitBuildSteps';
import type { CircuitWorksId, LoopRailway, LoopStationId } from './loopRailwayState';
import { edgeBetween } from './routeTiles';
import { entryEdgesOf, networkOf, shapeOf, type LoopPieceShape } from './trackNetwork';

export interface LoopTrackPiece {
  readonly tile: TileCoordinate;
  /** Null only where the edges make no legal piece, which a sound network never has. */
  readonly shape: LoopPieceShape | null;
  readonly entryEdges: readonly TileEdge[];
  /** Straight on first, then a diverge's side. */
  readonly exitEdges: readonly TileEdge[];
  /** Every edge the rails reach, as the old TrackPiece.connectedEdges. */
  readonly connectedEdges: readonly TileEdge[];
  readonly railLevel: number;
  readonly isBridge: boolean;
  readonly hasLevelCrossing: boolean;
  readonly stationId: LoopStationId | null;
  readonly inService: boolean;
  /** The works a piece not yet in service belongs to. */
  readonly circuitWorksId: CircuitWorksId | null;
}

/** Track in service in map order, then each unfinished circuit's laid pieces in build order. */
export function loopTrackPiecesOf(railway: LoopRailway): LoopTrackPiece[] {
  const network = networkOf(railway);
  const stationByKey = new Map(Object.values(railway.stations).map((station) => [tileKey(station.tile), station.id]));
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
      circuitWorksId: null,
    };
  });
  const beingBuilt = Object.values(railway.unfinishedCircuits)
    .sort((first, second) => first.id.localeCompare(second.id))
    .flatMap((circuit) =>
      circuit.tiles.slice(0, builtTileCount(circuit)).map((trackTile, index): LoopTrackPiece => {
        const cameFrom = index === 0 ? (circuit.leavesFrom ?? circuit.tiles[circuit.tiles.length - 1]?.tile ?? null) : (circuit.tiles[index - 1]?.tile ?? null);
        const entryEdges = cameFrom === null ? [] : [edgeBetween(trackTile.tile, cameFrom)];
        return {
          tile: trackTile.tile,
          shape: plainShapeOf(entryEdges[0], trackTile.exitEdges[0]),
          entryEdges,
          exitEdges: trackTile.exitEdges,
          connectedEdges: [...entryEdges, ...trackTile.exitEdges],
          railLevel: trackTile.railLevel,
          isBridge: trackTile.isBridge,
          hasLevelCrossing: trackTile.hasLevelCrossing,
          stationId: null,
          inService: false,
          circuitWorksId: circuit.id,
        };
      }),
    );
  return [...inService, ...beingBuilt];
}

/** A piece being built is plain (it becomes a junction only at the ends, which are track in service). */
function plainShapeOf(entry: TileEdge | undefined, exit: TileEdge | undefined): LoopPieceShape | null {
  if (entry === undefined || exit === undefined || entry === exit) {
    return null;
  }
  return entry === oppositeEdge(exit) ? 'straight' : 'curve';
}
