// The permanent way of one tile of track: a gravel ballast bed on the graded
// formation, timber sleepers across it and two iron rails on top, all
// following the tile's rail runs round curves and up slopes. At a junction
// the switch timbers lengthen under the diverging rails, as on a real
// turnout. Track still being built shows only what the builders have done:
// graded earth, then ballast, then sleepers, then rails.

import { Vector3, type Color } from 'three';
import type { FlatMeshBuilder } from '../FlatMeshBuilder';
import { edgeStep, type DrawnTrackPiece } from './drawnTrackPieces';
import { junctionEdges, pointAlongRun, sidewaysOf, type RailPoint, type RailRun } from './railRuns';
import {
  ballastFootBelowGround,
  ballastFootWidth,
  ballastTopAboveFormation,
  ballastTopWidth,
  railGauge,
  railHeight,
  railTopAboveFormation,
  railWidth,
  sleeperLength,
  sleeperSpacingTiles,
  sleeperTopAboveFormation,
  sleeperWidth,
  trackColours,
} from './trackDimensions';

/** The meshes track is gathered into: matte (ballast, timber, stone) and metal (rails, ironwork). */
export interface TrackBuilders {
  readonly matte: FlatMeshBuilder;
  readonly metal: FlatMeshBuilder;
}

/** How far the builders have got with a tile, in the order they work. */
export type TrackBuildStage = 'staked' | 'graded' | 'ballasted' | 'sleepered' | 'complete';

export function stageOfBuiltFraction(builtFraction: number): TrackBuildStage {
  if (builtFraction >= 1) return 'complete';
  if (builtFraction >= 0.75) return 'sleepered';
  if (builtFraction >= 0.45) return 'ballasted';
  if (builtFraction > 0.02) return 'graded';
  return 'staked';
}

/** Diverging runs lie this much lower, so their ballast never flickers against the straight's. */
const divergingDrop = 0.004;
/** Switch timbers under a junction reach no farther than this from the straight's middle line. */
const longestSwitchTimberReach = 0.46;

export function addTrackBed(
  builders: TrackBuilders,
  piece: DrawnTrackPiece,
  runs: readonly RailRun[],
  stage: TrackBuildStage,
  groundHeightAt: (x: number, z: number) => number,
): void {
  if (stage === 'staked') {
    return;
  }
  for (const run of runs) {
    const drop = run.role === 'diverging' ? divergingDrop : 0;
    if (stage === 'graded') {
      addGradedStrip(builders.matte, run, drop);
      continue;
    }
    if (!piece.isBridge) {
      addBallast(builders.matte, run, drop, groundHeightAt);
    }
    if (stage === 'complete') {
      for (const railOffset of [-railGauge / 2, railGauge / 2]) {
        addRail(builders.metal, run, railOffset, drop);
      }
    }
  }
  if (stage === 'sleepered' || stage === 'complete') {
    addSleepers(builders.matte, piece, runs);
  }
}

function offsetPoint(point: RailPoint, across: number, height: number): Vector3 {
  const sideways = sidewaysOf(point);
  return new Vector3(point.x + sideways.x * across, height, point.z + sideways.z * across);
}

/** Each consecutive pair of points along a run, as a stretch to build a section over. */
function forEachStretch(run: RailRun, visit: (from: RailPoint, to: RailPoint) => void): void {
  for (let index = 0; index + 1 < run.points.length; index += 1) {
    const from = run.points[index];
    const to = run.points[index + 1];
    if (from !== undefined && to !== undefined) {
      visit(from, to);
    }
  }
}

/** A strip extruded along the run from a cross-section of points, each face painted its own colour. */
function extrudeAlong(builder: FlatMeshBuilder, run: RailRun, crossSection: (point: RailPoint) => readonly Vector3[], faceColours: readonly Color[]): void {
  forEachStretch(run, (from, to) => {
    const fromSection = crossSection(from);
    const toSection = crossSection(to);
    for (let face = 0; face + 1 < fromSection.length; face += 1) {
      const colour = faceColours[face] ?? faceColours[0];
      const fromFirst = fromSection[face];
      const fromSecond = fromSection[face + 1];
      const toFirst = toSection[face];
      const toSecond = toSection[face + 1];
      if (colour !== undefined && fromFirst && fromSecond && toFirst && toSecond) {
        builder.addQuad(fromFirst, toFirst, toSecond, fromSecond, colour);
      }
    }
  });
}

function addGradedStrip(builder: FlatMeshBuilder, run: RailRun, drop: number): void {
  const halfWidth = ballastFootWidth / 2;
  extrudeAlong(builder, run, (point) => [offsetPoint(point, -halfWidth, point.height + 0.006 - drop), offsetPoint(point, halfWidth, point.height + 0.006 - drop)], [trackColours.freshEarth]);
}

function addBallast(builder: FlatMeshBuilder, run: RailRun, drop: number, groundHeightAt: (x: number, z: number) => number): void {
  const crossSection = (point: RailPoint) => {
    const top = point.height + ballastTopAboveFormation - drop;
    const footAt = (across: number) => {
      const foot = offsetPoint(point, across, 0);
      return offsetPoint(point, across, Math.min(groundHeightAt(foot.x, foot.z), top) - ballastFootBelowGround);
    };
    return [footAt(-ballastFootWidth / 2), offsetPoint(point, -ballastTopWidth / 2, top), offsetPoint(point, ballastTopWidth / 2, top), footAt(ballastFootWidth / 2)];
  };
  extrudeAlong(builder, run, crossSection, [trackColours.ballastShade, trackColours.ballast, trackColours.ballastShade]);
}

function addRail(builder: FlatMeshBuilder, run: RailRun, railOffset: number, drop: number): void {
  const crossSection = (point: RailPoint) => {
    const top = point.height + railTopAboveFormation - drop;
    const foot = top - railHeight;
    return [
      offsetPoint(point, railOffset - railWidth / 2, foot),
      offsetPoint(point, railOffset - railWidth / 2, top),
      offsetPoint(point, railOffset + railWidth / 2, top),
      offsetPoint(point, railOffset + railWidth / 2, foot),
    ];
  };
  extrudeAlong(builder, run, crossSection, [trackColours.rail, trackColours.railPolished, trackColours.rail]);
}

/**
 * Sleepers at an even spacing along each main run. At a junction they are
 * switch timbers, lengthened towards the branch to carry the diverging
 * rails; beyond their reach the diverging runs get sleepers of their own.
 */
function addSleepers(builder: FlatMeshBuilder, piece: DrawnTrackPiece, runs: readonly RailRun[]): void {
  const branchStep = branchStepOf(piece);
  for (const run of runs) {
    const count = Math.max(1, Math.round(run.lengthTiles / sleeperSpacingTiles));
    for (let index = 0; index < count; index += 1) {
      const fraction = (index + 0.5) / count;
      const point = pointAlongRun(run, fraction);
      if (run.role === 'diverging') {
        if (distanceFromTileMiddleLine(piece, point) > longestSwitchTimberReach - 0.12) {
          addSleeper(builder, point, -sleeperLength / 2, sleeperLength / 2, divergingDrop);
        }
        continue;
      }
      if (branchStep === null) {
        addSleeper(builder, point, -sleeperLength / 2, sleeperLength / 2, 0);
        continue;
      }
      const sideways = sidewaysOf(point);
      const branchSide = Math.sign(sideways.x * branchStep.column + sideways.z * branchStep.row) || 1;
      const reach = Math.min(divergingOffsetAt(fraction) + sleeperLength / 2, longestSwitchTimberReach);
      const [from, to] = branchSide > 0 ? [-sleeperLength / 2, reach] : [-reach, sleeperLength / 2];
      addSleeper(builder, point, from, to, 0);
    }
  }
}

/** How far a diverging rail has swung off the straight, a fraction of the way along it (quarter circles of radius half a tile). */
function divergingOffsetAt(fraction: number): number {
  const fromNearerEnd = Math.min(fraction, 1 - fraction);
  return 0.5 - Math.sqrt(Math.max(0.25 - fromNearerEnd * fromNearerEnd, 0));
}

function branchStepOf(piece: DrawnTrackPiece): { column: number; row: number } | null {
  const [first, second, third] = piece.edges;
  if (piece.shape !== 'junction' || first === undefined || second === undefined || third === undefined) {
    return null;
  }
  return edgeStep(junctionEdges([first, second, third]).branch);
}

/** Distance from the straight's middle line through the tile centre, for a junction's diverging sleepers. */
function distanceFromTileMiddleLine(piece: DrawnTrackPiece, point: RailPoint): number {
  const branchStep = branchStepOf(piece);
  if (branchStep === null) {
    return 0;
  }
  return Math.abs((point.x - piece.tile.column) * branchStep.column + (point.z - piece.tile.row) * branchStep.row);
}

function addSleeper(builder: FlatMeshBuilder, point: RailPoint, fromAcross: number, toAcross: number, drop: number): void {
  const sleeperHeight = sleeperTopAboveFormation - ballastTopAboveFormation + 0.01;
  const middleAcross = (fromAcross + toAcross) / 2;
  const centre = offsetPoint(point, middleAcross, point.height + sleeperTopAboveFormation - sleeperHeight / 2 - drop);
  const sideways = sidewaysOf(point);
  // A sleeper lies across the track: its long side runs sideways.
  builder.addBox(centre, new Vector3(sideways.x, 0, sideways.z), toAcross - fromAcross, sleeperWidth, sleeperHeight, trackColours.sleeper);
}
