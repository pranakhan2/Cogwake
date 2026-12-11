// One tile of track, everything on it: the permanent way, a bridge over
// water, a buffer stop, a point lever or a level crossing, or the
// surveyor's pegs if the builders have not started. Shared by laid track,
// track being built and the ghost of a drawn plan, so all three look alike.

import type { TileCoordinate } from '../../../simulation';
import { addBridge } from './bridgeGeometry';
import type { DrawnTrackPiece } from './drawnTrackPieces';
import { railRunsOf } from './railRuns';
import { addTrackBed, type TrackBuilders, type TrackBuildStage } from './trackBedGeometry';
import { addBufferStop, addLevelCrossing, addPointLever, addSurveyPegs } from './trackFittings';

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
}
