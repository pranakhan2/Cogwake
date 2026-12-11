// A solid wrapped tightly around a handful of points. Handy for wedges,
// prisms, roof ends and natural rocks alike.

import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import type { Vec3 } from '../assembly/placement';

export function createConvexGeometry(points: readonly Vec3[]): BufferGeometry {
  return new ConvexGeometry(points.map(([x, y, z]) => new Vector3(x, y, z)));
}

/**
 * A triangular prism running along x: a gable end, a ramp, a roof ridge.
 * The triangle has its base on y = 0, spans `depth` along z and peaks at `height`.
 */
export function createPrismGeometry(length: number, depth: number, height: number): BufferGeometry {
  const halfLength = length / 2;
  const halfDepth = depth / 2;
  return createConvexGeometry([
    [-halfLength, 0, -halfDepth],
    [-halfLength, 0, halfDepth],
    [-halfLength, height, 0],
    [halfLength, 0, -halfDepth],
    [halfLength, 0, halfDepth],
    [halfLength, height, 0],
  ]);
}
