// A train line's whole route as drawn: its track segments' smooth paths laid
// end to end, in the order the train runs them. Each segment is rounded on
// its own (see RoutePath), exactly as TrackLayer draws it, so a train placed
// along this route sits on the drawn rails even where a line turns at a
// station between two segments.

import type { TileCoordinate } from '../../simulation';
import { RoutePath, type PathPoint } from './routePath';

interface SegmentPlacement {
  readonly path: RoutePath;
  /** Where the segment begins along the route, as the simulation counts tiles. */
  readonly startTileDistance: number;
  /** Where it begins along the drawn route. */
  readonly startArcDistance: number;
}

export class RailwayRoute {
  readonly arcLengthTiles: number;
  private readonly segments: readonly SegmentPlacement[];

  /** `segmentTiles` lists each segment's tiles, each running on from where the last ended. */
  constructor(segmentTiles: readonly (readonly TileCoordinate[])[]) {
    const segments: SegmentPlacement[] = [];
    let tileDistance = 0;
    let arcDistance = 0;
    for (const tiles of segmentTiles) {
      const path = new RoutePath(tiles);
      segments.push({ path, startTileDistance: tileDistance, startArcDistance: arcDistance });
      tileDistance += path.lengthTiles;
      arcDistance += path.arcLengthTiles;
    }
    this.segments = segments;
    this.arcLengthTiles = arcDistance;
  }

  /** Turns a distance along the route as the simulation counts it into a distance along the drawn rails. */
  arcDistanceAt(tileDistance: number): number {
    const segment = this.segmentContaining((candidate) => tileDistance <= candidate.startTileDistance + candidate.path.lengthTiles);
    return segment === undefined ? 0 : segment.startArcDistance + segment.path.arcDistanceAt(tileDistance - segment.startTileDistance);
  }

  /** The point a distance along the drawn rails; beyond either end the rails carry straight on. */
  pointAtArcDistance(arcDistance: number): PathPoint {
    const segment = arcDistance < 0
      ? this.segments[0]
      : this.segmentContaining((candidate) => arcDistance <= candidate.startArcDistance + candidate.path.arcLengthTiles);
    if (segment === undefined) {
      return { x: 0, z: 0, headingX: 0, headingZ: 1 };
    }
    return segment.path.pointAtArcDistance(arcDistance - segment.startArcDistance);
  }

  /** The first segment that `isPastIt`, or the last one if none is. */
  private segmentContaining(isPastIt: (segment: SegmentPlacement) => boolean): SegmentPlacement | undefined {
    return this.segments.find(isPastIt) ?? this.segments[this.segments.length - 1];
  }
}
