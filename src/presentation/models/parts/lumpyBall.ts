// A ball pushed out of round: the base shape for foliage, shrubs, rocks and
// ore. Vertices are nudged by a hash of where they are, so the duplicated
// corners of neighbouring facets move together and no cracks open.

import { IcosahedronGeometry } from 'three';
import type { BufferGeometry } from 'three';

export interface LumpyBallOptions {
  readonly radius: number;
  /** How far each vertex may move, as a share of the radius. */
  readonly lumpiness: number;
  readonly seed: number;
  /** 0 gives 20 big facets (rocks); 1 gives 80 (foliage). */
  readonly detail?: 0 | 1;
}

export function createLumpyBallGeometry(ball: LumpyBallOptions): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, ball.detail ?? 1);
  const positions = geometry.getAttribute('position');
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const x = positions.getX(vertex);
    const y = positions.getY(vertex);
    const z = positions.getZ(vertex);
    const push = 1 + hashToSignedUnit(x, y, z, ball.seed) * ball.lumpiness;
    positions.setXYZ(vertex, x * push * ball.radius, y * push * ball.radius, z * push * ball.radius);
  }
  return geometry;
}

/** A repeatable value in [-1, 1] for a point, so the same point always moves the same way. */
export function hashToSignedUnit(x: number, y: number, z: number, seed: number): number {
  const rounded = (value: number): number => Math.round(value * 1000);
  let hash = Math.imul(rounded(x), 73856093) ^ Math.imul(rounded(y), 19349663) ^ Math.imul(rounded(z), 83492791) ^ Math.imul(seed, 2654435761);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash ^= hash >>> 16;
  return ((hash >>> 0) / 4294967295) * 2 - 1;
}
