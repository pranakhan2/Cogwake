// Positions, turns and scales a part geometry in model space before it is
// merged, so model files can say where a part goes in one readable line.

import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';

/** A point or direction in model space: x to the right, y up, z towards the front. */
export type Vec3 = readonly [x: number, y: number, z: number];

export interface Placement {
  /** Where the part's origin goes. */
  readonly at?: Vec3;
  /** Rotation in radians about x, y and z, applied in that order. */
  readonly turn?: Vec3;
  /** Uniform scale, or a scale per axis. */
  readonly scale?: number | Vec3;
}

const placementMatrix = new Matrix4();
const placementRotation = new Quaternion();
const placementEuler = new Euler();
const placementPosition = new Vector3();
const placementScale = new Vector3();

/** Moves the geometry in place and returns it, for chaining into an assembly. */
export function placed<TGeometry extends BufferGeometry>(geometry: TGeometry, placement: Placement): TGeometry {
  const [x, y, z] = placement.at ?? [0, 0, 0];
  const [turnX, turnY, turnZ] = placement.turn ?? [0, 0, 0];
  const scale = placement.scale ?? 1;
  const [scaleX, scaleY, scaleZ] = typeof scale === 'number' ? [scale, scale, scale] : scale;

  placementRotation.setFromEuler(placementEuler.set(turnX, turnY, turnZ));
  placementMatrix.compose(placementPosition.set(x, y, z), placementRotation, placementScale.set(scaleX, scaleY, scaleZ));
  geometry.applyMatrix4(placementMatrix);
  return geometry;
}

/** Quarter and half turns, so rotations read as words rather than fractions of pi. */
export const quarterTurn = Math.PI / 2;
export const halfTurn = Math.PI;
export const fullTurn = Math.PI * 2;
