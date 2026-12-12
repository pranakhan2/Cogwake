// Planned track as a surveyor would mark it out before anyone digs: a timber
// peg either side of every tile with a taut cream string between them along
// both edges of the formation, and a bright flag on every other pair. Drawn
// solid, it reads as something on the ground rather than a diagram, and
// nothing like built track, which has neither pegs nor string.

import { Vector3 } from 'three';
import type { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import type { DrawnTrackPiece } from '../../entities/railway/drawnTrackPieces';
import { pointAlongRun, railRunsOf, sidewaysOf, type RailPoint } from '../../entities/railway/railRuns';
import { trackColours } from '../../entities/railway/trackDimensions';

/** Pegs and string stand this far either side of the middle of the track: the edge of the formation. */
const stakeOutHalfWidthTiles = 0.25;
const pegHeightTiles = 0.12;
const pegThicknessTiles = 0.022;
/** The string runs a little below the peg tops. */
const stringHeightTiles = 0.09;
const stringThicknessTiles = 0.011;
const flagSize = { length: 0.07, height: 0.04, thickness: 0.008 };

/** Adds the pegs and string for one piece of planned track; `pieceIndex` alternates the flags. */
export function addStakeOut(builder: FlatMeshBuilder, piece: DrawnTrackPiece, pieceIndex: number): void {
  for (const run of railRunsOf(piece)) {
    for (const side of [-1, 1]) {
      for (let index = 0; index + 1 < run.points.length; index += 1) {
        const from = run.points[index];
        const to = run.points[index + 1];
        if (from !== undefined && to !== undefined) {
          builder.addBeam(beside(from, side, stringHeightTiles), beside(to, side, stringHeightTiles), stringThicknessTiles, trackColours.cream);
        }
      }
      // Over water the string is enough: there is no ground to drive a peg into.
      if (!piece.isBridge) {
        addPeg(builder, pointAlongRun(run, 0.5), side, pieceIndex % 2 === 0);
      }
    }
  }
}

function addPeg(builder: FlatMeshBuilder, point: RailPoint, side: number, hasFlag: boolean): void {
  const foot = beside(point, side, -0.02);
  const top = beside(point, side, pegHeightTiles);
  builder.addBeam(foot, top, pegThicknessTiles, trackColours.sleeper);
  if (hasFlag) {
    const along = new Vector3(point.headingX, 0, point.headingZ);
    const flagCentre = top.clone().add(along.clone().multiplyScalar(flagSize.length / 2)).add(new Vector3(0, -flagSize.height / 2, 0));
    builder.addBox(flagCentre, along, flagSize.length, flagSize.thickness, flagSize.height, trackColours.surveyFlag);
  }
}

/** A point at the edge of the formation, on one side of the track, this high above it. */
function beside(point: RailPoint, side: number, height: number): Vector3 {
  const sideways = sidewaysOf(point);
  return new Vector3(point.x + sideways.x * stakeOutHalfWidthTiles * side, point.height + height, point.z + sideways.z * stakeOutHalfWidthTiles * side);
}
