// A box with chamfered edges: the basic brick of every model. The narrow
// chamfer faces catch the light and keep silhouettes from looking like
// raw cubes.

import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

export interface BoxSize {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

/** Origin at the centre of the bottom face. */
export function createBevelledBoxGeometry(size: BoxSize, bevel: number): BufferGeometry {
  const halfWidth = size.width / 2;
  const halfDepth = size.depth / 2;
  const chamfer = Math.min(bevel, halfWidth * 0.9, halfDepth * 0.9, size.height * 0.45);
  const cornerPoints: Vector3[] = [];
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      for (const bottomOrTop of [0, 1]) {
        const y = bottomOrTop * size.height;
        const insetY = bottomOrTop === 0 ? chamfer : size.height - chamfer;
        const insetX = sideX * (halfWidth - chamfer);
        const insetZ = sideZ * (halfDepth - chamfer);
        // Each corner becomes a small triangle: three points, each on one of the
        // corner's faces and pulled in from the two edges it touches.
        cornerPoints.push(
          new Vector3(sideX * halfWidth, insetY, insetZ),
          new Vector3(insetX, y, insetZ),
          new Vector3(insetX, insetY, sideZ * halfDepth),
        );
      }
    }
  }
  return chamfer > 0 ? new ConvexGeometry(cornerPoints) : createConvexFromCorners(halfWidth, size.height, halfDepth);
}

function createConvexFromCorners(halfWidth: number, height: number, halfDepth: number): BufferGeometry {
  const corners: Vector3[] = [];
  for (const sideX of [-1, 1]) for (const sideZ of [-1, 1]) for (const y of [0, height]) corners.push(new Vector3(sideX * halfWidth, y, sideZ * halfDepth));
  return new ConvexGeometry(corners);
}
