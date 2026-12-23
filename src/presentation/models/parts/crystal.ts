// A six-sided crystal: a tapering shaft with a slanted point, standing on
// its base at the origin. Leaning ones are turned by whoever places them.

import type { BufferGeometry } from 'three';
import type { Vec3 } from '../assembly/placement';
import { createConvexGeometry } from './convexShape';

const sides = 6;
/** The shaft narrows a little from the ground up to where the point begins. */
const shoulderShareOfRadius = 0.82;
const shoulderShareOfHeight = 0.72;
/** The point stands off centre, as crystals' points do. */
const pointLeanShareOfRadius = 0.35;

export function createCrystalGeometry(height: number, radius: number): BufferGeometry {
  const ring = (ringRadius: number, y: number): Vec3[] =>
    Array.from({ length: sides }, (_, index): Vec3 => {
      const angle = (index / sides) * Math.PI * 2;
      return [Math.cos(angle) * ringRadius, y, Math.sin(angle) * ringRadius];
    });
  return createConvexGeometry([
    ...ring(radius, 0),
    ...ring(radius * shoulderShareOfRadius, height * shoulderShareOfHeight),
    [radius * pointLeanShareOfRadius, height, 0],
  ]);
}
