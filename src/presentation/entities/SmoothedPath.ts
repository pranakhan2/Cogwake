// A path along tiles smoothed into a flowing curve, for ships. Sea routes
// are found in edge steps, so a diagonal crossing is a staircase; a ship
// steering through every step would zigzag. Averaging nearby points of the
// rounded path gives the sweeping course a helmsman would take, while
// distances still match the simulation's count of tiles along the path.

import type { TileCoordinate } from '../../simulation';
import { RoutePath, type PathPoint } from './routePath';

const sampleStepTiles = 0.25;
/** Points within this many samples either side are averaged: about a tile and a half. */
const smoothingReachSamples = 6;

export class SmoothedPath {
  readonly lengthTiles: number;
  private readonly route: RoutePath;
  private readonly points: PathPoint[];

  constructor(tiles: readonly TileCoordinate[]) {
    this.route = new RoutePath(tiles);
    this.lengthTiles = this.route.lengthTiles;
    this.points = smoothPoints(this.route.sample(sampleStepTiles));
  }

  pointAt(distanceTiles: number): PathPoint {
    const lastIndex = this.points.length - 1;
    const arcLength = this.route.arcLengthTiles;
    const position = arcLength === 0 ? 0 : (this.route.arcDistanceAt(distanceTiles) / arcLength) * lastIndex;
    const fromIndex = Math.min(Math.floor(position), Math.max(lastIndex - 1, 0));
    const from = this.points[fromIndex];
    const to = this.points[Math.min(fromIndex + 1, lastIndex)] ?? from;
    if (from === undefined || to === undefined) {
      return { x: 0, z: 0, headingX: 0, headingZ: 1 };
    }
    const blend = position - fromIndex;
    const headingX = from.headingX + (to.headingX - from.headingX) * blend;
    const headingZ = from.headingZ + (to.headingZ - from.headingZ) * blend;
    const headingLength = Math.hypot(headingX, headingZ) || 1;
    return {
      x: from.x + (to.x - from.x) * blend,
      z: from.z + (to.z - from.z) * blend,
      headingX: headingX / headingLength,
      headingZ: headingZ / headingLength,
    };
  }
}

/** Moving average of positions, with the reach shrinking towards the ends so they stay put. */
function smoothPoints(points: readonly PathPoint[]): PathPoint[] {
  const smoothed = points.map((point, index) => {
    const reach = Math.min(smoothingReachSamples, index, points.length - 1 - index);
    let totalX = 0;
    let totalZ = 0;
    for (let offset = -reach; offset <= reach; offset += 1) {
      totalX += points[index + offset]?.x ?? point.x;
      totalZ += points[index + offset]?.z ?? point.z;
    }
    const count = reach * 2 + 1;
    return { x: totalX / count, z: totalZ / count, headingX: point.headingX, headingZ: point.headingZ };
  });
  return smoothed.map((point, index) => {
    const before = smoothed[Math.max(index - 1, 0)] ?? point;
    const after = smoothed[Math.min(index + 1, smoothed.length - 1)] ?? point;
    const headingX = after.x - before.x;
    const headingZ = after.z - before.z;
    const length = Math.hypot(headingX, headingZ);
    return length === 0 ? point : { ...point, headingX: headingX / length, headingZ: headingZ / length };
  });
}
