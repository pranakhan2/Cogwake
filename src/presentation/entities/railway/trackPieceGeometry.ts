// One tile of track, everything on it: the permanent way, a bridge over
// water, a buffer stop, a point lever or a level crossing, an arrow the way
// trains run, or the surveyor's pegs if the builders have not started. Shared by laid track,
// track being built and the ghost of a drawn plan, so all three look alike.

import type { TileCoordinate } from '../../../simulation';
import type { TileEdge } from '../../../simulation/railway';
import { addBridge } from './bridgeGeometry';
import type { DrawnTrackPiece } from './drawnTrackPieces';
import { railRunsOf } from './railRuns';
import { addTrackBed, type TrackBuilders, type TrackBuildStage } from './trackBedGeometry';
import { addBufferStop, addDirectionArrow, addLevelCrossing, addPointLever, addSurveyPegs } from './trackFittings';

export function addTrackPiece(
  builders: TrackBuilders,
  piece: DrawnTrackPiece,
  stage: TrackBuildStage,
  groundHeightAt: (x: number, z: number) => number,
  isBridgeAt: (tile: TileCoordinate) => boolean,
): void {
  const runs = railRunsOf(piece);
  const [mainRun] = runs;
  if (mainRun === undefined) {
    return;
  }
  if (stage === 'staked') {
    addSurveyPegs(builders, mainRun);
    return;
  }
  addTrackBed(builders, piece, runs, stage, groundHeightAt);
  if (piece.isBridge) {
    addBridge(builders, piece, mainRun, stage, groundHeightAt, isBridgeAt);
  }
  if (stage !== 'complete') {
    return;
  }
  if (piece.shape === 'bufferStop' || piece.shape === 'lone') {
    addBufferStop(builders, mainRun);
  }
  if (piece.shape === 'junction') {
    addPointLever(builders, piece, mainRun);
  }
  if (piece.hasLevelCrossing) {
    addLevelCrossing(builders, mainRun);
  }
  const exitEdge = arrowExitOf(piece);
  if (exitEdge !== null) {
    addDirectionArrow(builders, mainRun, exitEdge);
  }
}

/** Arrows go on every few tiles of plain straight track, often enough to read the way round without cluttering it. */
const arrowEveryTiles = 3;

/** The edge an arrow on this piece points to, or null where none is painted. */
function arrowExitOf(piece: DrawnTrackPiece): TileEdge | null {
  const isPlainStraight = piece.shape === 'straight' && !piece.isStation && !piece.isBridge && !piece.hasLevelCrossing;
  const [exitEdge] = piece.travel?.exitEdges ?? [];
  const isSpaced = (piece.tile.column + piece.tile.row) % arrowEveryTiles === 0;
  return isPlainStraight && isSpaced && exitEdge !== undefined && piece.travel?.exitEdges.length === 1 ? exitEdge : null;
}
