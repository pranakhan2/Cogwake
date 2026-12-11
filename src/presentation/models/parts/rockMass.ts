// A craggy lump of rock with a few big facets, for cliffs, quarries, rock
// scenery and ore outcrops. Built from a jittered cloud of points wrapped
// in a convex hull, so every rock is solid and faceted but no two alike.

import type { BufferGeometry } from 'three';
import type { Vec3 } from '../assembly/placement';
import { createSeededRandom } from '../assembly/seededRandom';
import { createConvexGeometry } from './convexShape';

export interface RockMassOptions {
  /** Half extents of the rock along x, y and z. */
  readonly size: Vec3;
  readonly seed: number;
  /** More points give a rounder rock; fewer, a blockier one. */
  readonly pointCount?: number;
  /** Lifts the rock so it sits on y = 0 with a flat, partly buried base. */
  readonly flatBottom?: boolean;
}

export function createRockMassGeometry(rock: RockMassOptions): BufferGeometry {
  const random = createSeededRandom(rock.seed);
  const [halfX, halfY, halfZ] = rock.size;
  const points: Vec3[] = [];
  const pointCount = rock.pointCount ?? 14;
  for (let point = 0; point < pointCount; point += 1) {
    // Points on a jittered sphere, squashed to the rock's proportions.
    const height = random.between(-1, 1);
    const around = random.between(0, Math.PI * 2);
    const ring = Math.sqrt(1 - height * height);
    const reach = random.between(0.82, 1);
    const y = height * halfY * reach;
    points.push([Math.cos(around) * ring * halfX * reach, rock.flatBottom === true ? Math.max(0, y + halfY * 0.6) : y, Math.sin(around) * ring * halfZ * reach]);
  }
  return createConvexGeometry(points);
}
