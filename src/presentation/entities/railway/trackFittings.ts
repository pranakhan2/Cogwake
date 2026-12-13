// The small things that make track read at a glance: a buffer stop at the
// end of a line, a point lever beside a junction, the timber deck and
// crossing signs of a level crossing, an arrow showing which way trains run,
// the marker post at the open end of a line not yet looped, and the surveyor's pegs and flags that mark out track the builders have
// not started yet.

import { Vector3 } from 'three';
import type { TileEdge } from '../../../simulation/railway';
import { edgeStep, type DrawnTrackPiece } from './drawnTrackPieces';
import { junctionEdges, pointAlongRun, sidewaysOf, type RailPoint, type RailRun } from './railRuns';
import type { TrackBuilders } from './trackBedGeometry';
import { ballastTopAboveFormation, railGauge, railTopAboveFormation, sleeperLength, sleeperTopAboveFormation, trackColours } from './trackDimensions';

function offsetPoint(point: RailPoint, across: number, along: number, height: number): Vector3 {
  const sideways = sidewaysOf(point);
  return new Vector3(
    point.x + sideways.x * across + point.headingX * along,
    point.height + height,
    point.z + sideways.z * across + point.headingZ * along,
  );
}

function headingVector(point: RailPoint): Vector3 {
  return new Vector3(point.headingX, 0, point.headingZ);
}

function sidewaysVector(point: RailPoint): Vector3 {
  const sideways = sidewaysOf(point);
  return new Vector3(sideways.x, 0, sideways.z);
}

/** A timber-and-iron buffer stop across the rails at the far end of the run, facing back along it. */
export function addBufferStop(builders: TrackBuilders, run: RailRun): void {
  const end = run.points[run.points.length - 1];
  if (end === undefined) {
    return;
  }
  const buffersHeight = railTopAboveFormation + 0.06;
  for (const side of [-1, 1]) {
    const foot = offsetPoint(end, side * railGauge / 2, 0.02, 0.02);
    builders.metal.addBeam(foot, offsetPoint(end, side * railGauge / 2, 0.02, buffersHeight + 0.03), 0.025, trackColours.girder);
    // A raking strut braces each post from behind.
    builders.metal.addBeam(offsetPoint(end, side * railGauge / 2, 0.13, 0.03), offsetPoint(end, side * railGauge / 2, 0.02, buffersHeight), 0.018, trackColours.girder);
    const buffer = offsetPoint(end, side * railGauge / 2, -0.012, buffersHeight);
    builders.metal.addBox(buffer.clone().add(new Vector3(0, -0.012, 0)), headingVector(end), 0.03, 0.03, 0.024, trackColours.brass);
  }
  builders.matte.addBox(offsetPoint(end, 0, 0.005, buffersHeight - 0.022), sidewaysVector(end), railGauge + 0.1, 0.035, 0.045, trackColours.signalRed);
  // A low heap of sand behind the stop.
  builders.matte.addBox(offsetPoint(end, 0, 0.12, 0.035), sidewaysVector(end), railGauge + 0.06, 0.12, 0.05, trackColours.freshEarth);
}

/**
 * A tall striped post with a flag, beside the open end of a line that is not
 * a loop yet: where the player should carry the line on from.
 */
export function addOpenEndMarker(builders: TrackBuilders, run: RailRun): void {
  const end = run.points[run.points.length - 1];
  if (end === undefined) {
    return;
  }
  const foot = offsetPoint(end, railGauge / 2 + 0.16, -0.05, 0);
  const bands = [trackColours.cream, trackColours.signalRed, trackColours.cream, trackColours.signalRed];
  const bandHeight = 0.12;
  bands.forEach((colour, index) => {
    const bottom = foot.clone().add(new Vector3(0, index * bandHeight, 0));
    builders.matte.addBeam(bottom, bottom.clone().add(new Vector3(0, bandHeight, 0)), 0.026, colour);
  });
  const top = foot.clone().add(new Vector3(0, bands.length * bandHeight, 0));
  builders.matte.addBox(top.clone().add(sidewaysVector(end).multiplyScalar(0.06)).add(new Vector3(0, -0.05, 0)), sidewaysVector(end), 0.12, 0.01, 0.08, trackColours.surveyFlag);
  builders.metal.addBox(top.clone().add(new Vector3(0, 0.015, 0)), headingVector(end), 0.05, 0.03, 0.05, trackColours.brass);
}

/** A point lever in its little iron box beside the junction, on the side away from the branch. */
export function addPointLever(builders: TrackBuilders, piece: DrawnTrackPiece, mainRun: RailRun): void {
  const [first, second, third] = piece.edges;
  if (first === undefined || second === undefined || third === undefined) {
    return;
  }
  const branchStep = edgeStep(junctionEdges([first, second, third]).branch);
  const middle = pointAlongRun(mainRun, 0.5);
  const sideways = sidewaysOf(middle);
  const awayFromBranch = -(Math.sign(sideways.x * branchStep.column + sideways.z * branchStep.row) || 1);
  const leverBase = offsetPoint(middle, awayFromBranch * 0.32, 0, 0.035);
  builders.metal.addBox(leverBase, headingVector(middle), 0.09, 0.05, 0.05, trackColours.girder);
  const handleTop = offsetPoint(middle, awayFromBranch * 0.3, 0.035, 0.15);
  builders.metal.addBeam(leverBase.clone().add(new Vector3(0, 0.02, 0)), handleTop, 0.012, trackColours.brass);
  builders.matte.addBox(handleTop, headingVector(middle), 0.025, 0.025, 0.025, trackColours.signalRed);
}

/**
 * Timber planks laid along the rails, level with the rail tops, where a road
 * crosses (inside the rails and out to the sleeper ends, leaving a groove
 * for the wheel flanges), and a crossing sign at two corners.
 */
export function addLevelCrossing(builders: TrackBuilders, run: RailRun): void {
  const middle = pointAlongRun(run, 0.5);
  const deckHeight = railTopAboveFormation - 0.006;
  const flangeway = 0.016;
  const insideHalfWidth = railGauge / 2 - flangeway - 0.014;
  const outsideFrom = railGauge / 2 + flangeway + 0.014;
  const outsideTo = sleeperLength / 2 + 0.02;
  addPlanks(builders, middle, -insideHalfWidth, insideHalfWidth, deckHeight);
  for (const side of [-1, 1]) {
    addPlanks(builders, middle, side < 0 ? -outsideTo : outsideFrom, side < 0 ? -outsideFrom : outsideTo, deckHeight);
  }
  for (const corner of [-1, 1]) {
    addCrossingSign(builders, offsetPoint(middle, corner * 0.38, corner * -0.27, 0), headingVector(middle));
  }
}

/** Planks running along the track between two sideways offsets, from the ballast up to the deck. */
function addPlanks(builders: TrackBuilders, middle: RailPoint, fromAcross: number, toAcross: number, deckHeight: number): void {
  const crossingLength = 0.34;
  const plankWidth = 0.05;
  const gap = 0.006;
  const depth = deckHeight - ballastTopAboveFormation;
  const count = Math.max(1, Math.round((toAcross - fromAcross) / plankWidth));
  const width = (toAcross - fromAcross) / count;
  for (let plank = 0; plank < count; plank += 1) {
    const across = fromAcross + (plank + 0.5) * width;
    const colour = plank % 2 === 0 ? trackColours.deckLight : trackColours.deck;
    builders.matte.addBox(offsetPoint(middle, across, 0, deckHeight - depth / 2), headingVector(middle), crossingLength, width - gap, depth, colour);
  }
}

/** A post with a cream-and-red St Andrew's cross on top: the old warning of a railway crossing. */
function addCrossingSign(builders: TrackBuilders, foot: Vector3, alongTrack: Vector3): void {
  const postHeight = 0.24;
  const top = foot.clone().add(new Vector3(0, postHeight, 0));
  builders.metal.addBeam(foot, top, 0.016, trackColours.girder);
  const armLength = 0.075;
  const across = alongTrack.clone().multiplyScalar(armLength);
  const up = new Vector3(0, armLength * 0.75, 0);
  const crossCentre = top.clone().add(new Vector3(0, -0.04, 0));
  builders.matte.addBeam(crossCentre.clone().sub(across).sub(up), crossCentre.clone().add(across).add(up), 0.018, trackColours.cream);
  builders.matte.addBeam(crossCentre.clone().sub(across).add(up), crossCentre.clone().add(across).sub(up), 0.018, trackColours.signalRed);
  builders.metal.addBox(top.clone().add(new Vector3(0, 0.012, 0)), alongTrack, 0.03, 0.03, 0.024, trackColours.brass);
}

/**
 * A small cream arrow painted on the sleepers between the rails, pointing
 * the way trains leave the tile: every circuit runs one way round, and the
 * arrows show which.
 */
export function addDirectionArrow(builders: TrackBuilders, run: RailRun, exitEdge: TileEdge): void {
  const middle = pointAlongRun(run, 0.5);
  const step = edgeStep(exitEdge);
  const forward = new Vector3(step.column, 0, step.row);
  const across = new Vector3(-forward.z, 0, forward.x);
  const centre = new Vector3(middle.x, middle.height + sleeperTopAboveFormation + 0.004, middle.z);
  const at = (along: number, sideways: number) => centre.clone().addScaledVector(forward, along).addScaledVector(across, sideways);
  const halfWidth = railGauge * 0.36;
  const tip = at(0.12, 0);
  const notch = at(-0.03, 0);
  addFaceUp(builders, tip, at(-0.09, -halfWidth), notch);
  addFaceUp(builders, tip, notch, at(-0.09, halfWidth));
}

/** A flat triangle facing the sky, whichever order its corners come in. */
function addFaceUp(builders: TrackBuilders, first: Vector3, second: Vector3, third: Vector3): void {
  const upwardness = (second.z - first.z) * (third.x - first.x) - (second.x - first.x) * (third.z - first.z);
  if (upwardness >= 0) {
    builders.matte.addTriangle(first, second, third, trackColours.cream);
  } else {
    builders.matte.addTriangle(first, third, second, trackColours.cream);
  }
}

/** Timber pegs with bright flags either side of where track is to go, for work not yet begun. */
export function addSurveyPegs(builders: TrackBuilders, run: RailRun): void {
  for (const fraction of [0.2, 0.8]) {
    const point = pointAlongRun(run, fraction);
    for (const side of [-1, 1]) {
      const foot = offsetPoint(point, side * 0.24, 0, -0.02);
      const top = foot.clone().add(new Vector3(0, 0.13, 0));
      builders.matte.addBeam(foot, top, 0.014, trackColours.sleeper);
      if (fraction < 0.5) {
        builders.matte.addBox(top.clone().add(headingVector(point).multiplyScalar(0.025)).add(new Vector3(0, -0.015, 0)), headingVector(point), 0.05, 0.006, 0.03, trackColours.surveyFlag);
      }
    }
  }
}
