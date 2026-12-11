// Builds the 3D railway for one track segment: a gravel ballast bed that
// hugs the ground, timber sleepers across it and two iron rails on top, all
// following the smooth route path with its rounded corners.

import { Color, Vector3, type BufferGeometry } from 'three';
import type { TileCoordinate } from '../../simulation';
import { railwayWheelGauge } from '../models';
import { FlatMeshBuilder } from './FlatMeshBuilder';
import { pathLengthTiles, samplePath, type PathPoint } from './routePath';

/** Heights above the track bed (see trackBedHeightAt). Trains ride on the rail top. */
export const railTopAboveBed = 0.085;
const ballastTopAboveBed = 0.03;
const sleeperTopAboveBed = 0.055;
/** The ballast's foot is buried a little so no gap shows where the ground dips. */
const ballastFootBelowGround = 0.05;
const ballastTopWidth = 0.34;
const ballastFootWidth = 0.56;
const sleeperLength = 0.4;
const sleeperWidth = 0.065;
const sleeperSpacingTiles = 0.17;
/** The rails sit under the trains' wheels. */
const railGauge = railwayWheelGauge;
const railWidth = 0.028;
const railHeight = 0.032;
const sampleStepTiles = 0.1;

const ballastColour = new Color('#8d8576');
const ballastShadeColour = new Color('#6f6759');
const sleeperColour = new Color('#7a5232');
const railColour = new Color('#5d636b');

/** How far track runs on past a segment's ends, where they are the end stops of the line. */
export interface TerminusExtensions {
  readonly atStartTiles: number;
  readonly atEndTiles: number;
}

export interface TrackGeometries {
  /** Ballast and sleepers: matte, coloured per vertex. */
  readonly bed: BufferGeometry;
  /** The rails: drawn with a metallic material. */
  readonly rails: BufferGeometry;
}

/**
 * `bedHeightAt` gives the height the track bed lies at, already smoothed
 * along the ground; `groundHeightAt` the true ground, for the ballast's foot.
 * `lift` raises this segment a hair so crossing segments never flicker.
 */
export function buildTrackGeometries(
  tiles: readonly TileCoordinate[],
  bedHeightAt: (x: number, z: number) => number,
  groundHeightAt: (x: number, z: number) => number,
  lift: number,
  terminusExtensions: TerminusExtensions,
): TrackGeometries {
  const { atStartTiles, atEndTiles } = terminusExtensions;
  const samples = samplePath(tiles, sampleStepTiles, atStartTiles, atEndTiles);
  const bed = new FlatMeshBuilder();
  const rails = new FlatMeshBuilder();
  const heightOf = (point: PathPoint) => bedHeightAt(point.x, point.z) + lift;
  for (let index = 0; index + 1 < samples.length; index += 1) {
    const from = samples[index];
    const to = samples[index + 1];
    if (from === undefined || to === undefined) {
      continue;
    }
    addBallastStretch(bed, from, to, heightOf, groundHeightAt);
    for (const railOffset of [-railGauge / 2, railGauge / 2]) {
      addRailStretch(rails, from, to, heightOf, railOffset);
    }
  }
  addSleepers(bed, tiles, heightOf, terminusExtensions);
  return { bed: bed.build(), rails: rails.build() };
}

function sideways(point: PathPoint): Vector3 {
  return new Vector3(-point.headingZ, 0, point.headingX).normalize();
}

function offsetPoint(point: PathPoint, across: number, height: number): Vector3 {
  return new Vector3(point.x, height, point.z).addScaledVector(sideways(point), across);
}

function addBallastStretch(
  builder: FlatMeshBuilder,
  from: PathPoint,
  to: PathPoint,
  heightOf: (point: PathPoint) => number,
  groundHeightAt: (x: number, z: number) => number,
): void {
  const crossSection = (point: PathPoint) => {
    const top = heightOf(point) + ballastTopAboveBed;
    const footHeight = (across: number) => {
      const foot = offsetPoint(point, across, 0);
      return Math.min(groundHeightAt(foot.x, foot.z), top) - ballastFootBelowGround;
    };
    return [
      offsetPoint(point, -ballastFootWidth / 2, footHeight(-ballastFootWidth / 2)),
      offsetPoint(point, -ballastTopWidth / 2, top),
      offsetPoint(point, ballastTopWidth / 2, top),
      offsetPoint(point, ballastFootWidth / 2, footHeight(ballastFootWidth / 2)),
    ] as const;
  };
  const [fromLeftFoot, fromLeftTop, fromRightTop, fromRightFoot] = crossSection(from);
  const [toLeftFoot, toLeftTop, toRightTop, toRightFoot] = crossSection(to);
  builder.addQuad(fromLeftFoot, toLeftFoot, toLeftTop, fromLeftTop, ballastShadeColour);
  builder.addQuad(fromLeftTop, toLeftTop, toRightTop, fromRightTop, ballastColour);
  builder.addQuad(fromRightTop, toRightTop, toRightFoot, fromRightFoot, ballastShadeColour);
}

function addRailStretch(
  builder: FlatMeshBuilder,
  from: PathPoint,
  to: PathPoint,
  heightOf: (point: PathPoint) => number,
  railOffset: number,
): void {
  const crossSection = (point: PathPoint) => {
    const top = heightOf(point) + railTopAboveBed;
    const foot = top - railHeight;
    return [
      offsetPoint(point, railOffset - railWidth / 2, foot),
      offsetPoint(point, railOffset - railWidth / 2, top),
      offsetPoint(point, railOffset + railWidth / 2, top),
      offsetPoint(point, railOffset + railWidth / 2, foot),
    ] as const;
  };
  const [fromLeftFoot, fromLeftTop, fromRightTop, fromRightFoot] = crossSection(from);
  const [toLeftFoot, toLeftTop, toRightTop, toRightFoot] = crossSection(to);
  builder.addQuad(fromLeftFoot, toLeftFoot, toLeftTop, fromLeftTop, railColour);
  builder.addQuad(fromLeftTop, toLeftTop, toRightTop, fromRightTop, railColour);
  builder.addQuad(fromRightTop, toRightTop, toRightFoot, fromRightFoot, railColour);
}

function addSleepers(
  builder: FlatMeshBuilder,
  tiles: readonly TileCoordinate[],
  heightOf: (point: PathPoint) => number,
  extensions: TerminusExtensions,
): void {
  const length = pathLengthTiles(tiles) + extensions.atStartTiles + extensions.atEndTiles;
  const sleeperCount = Math.max(1, Math.round(length / sleeperSpacingTiles));
  for (const point of samplePath(tiles, length / sleeperCount, extensions.atStartTiles, extensions.atEndTiles)) {
    const sleeperHeight = sleeperTopAboveBed - ballastTopAboveBed + 0.01;
    const centre = new Vector3(point.x, heightOf(point) + sleeperTopAboveBed - sleeperHeight / 2, point.z);
    // A sleeper lies across the track: its long side runs sideways.
    builder.addBox(centre, sideways(point), sleeperLength, sleeperWidth, sleeperHeight, sleeperColour);
  }
}
