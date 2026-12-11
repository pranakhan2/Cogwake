// The plain solids that parts are made from, each with a convenient origin
// and a low, faceted side count so they stay cheap and read as low-poly.

import { CylinderGeometry, IcosahedronGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { Vec3 } from '../assembly/placement';

export const defaultRoundSides = 10;

/** An upright cylinder (or tapered column) with its origin at the centre of the bottom face. */
export function createColumnGeometry(bottomRadius: number, height: number, topRadius = bottomRadius, sides = defaultRoundSides): BufferGeometry {
  const geometry = new CylinderGeometry(topRadius, bottomRadius, height, sides);
  geometry.translate(0, height / 2, 0);
  return geometry;
}

const upwards = new Vector3(0, 1, 0);

/** A rod from one point to another: struts, pipes, axles, rails. */
export function createRodGeometry(from: Vec3, to: Vec3, radius: number, sides = 6): BufferGeometry {
  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const direction = end.clone().sub(start);
  const length = direction.length();
  const geometry = new CylinderGeometry(radius, radius, length, sides);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(upwards, direction.normalize()));
  const middle = start.add(end).multiplyScalar(0.5);
  geometry.translate(middle.x, middle.y, middle.z);
  return geometry;
}

/** A disc or drum lying with its axis along z (a wheel, a porthole, a clock face), centred on the origin. */
export function createDiscGeometry(radius: number, thickness: number, sides = 14): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, thickness, sides);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

/** A ring with its axis along z, centred on the origin: rims, bands, porthole frames. Pass an arc below a full turn for an arch. */
export function createRingGeometry(radius: number, tubeRadius: number, sides = 14, arc = Math.PI * 2): BufferGeometry {
  return new TorusGeometry(radius, tubeRadius, 3, sides, arc);
}

/** A faceted ball centred on the origin: domes, finials, rivet heads, puffs of foliage. */
export function createBallGeometry(radius: number, detail = 0): BufferGeometry {
  return new IcosahedronGeometry(radius, detail);
}

/** A half ball sitting on y = 0: domes and cupolas. */
export function createDomeGeometry(radius: number, sides = 10, rings = 3): BufferGeometry {
  return new SphereGeometry(radius, sides, rings, 0, Math.PI * 2, 0, Math.PI / 2);
}
