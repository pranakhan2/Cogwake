// The airship's envelope: a long rounded body, fuller towards the nose than
// the tail, turned like a chair leg about the z axis.

import { LatheGeometry, Vector2, type BufferGeometry } from 'three';

export interface EnvelopeShape {
  readonly halfLength: number;
  /** At its fullest. */
  readonly radius: number;
}

const roundSides = 16;
const lengthwisePieces = 9;

/** How far the skin stands from the axis at `z`; 0 at the tips. */
export function envelopeRadiusAt({ halfLength, radius }: EnvelopeShape, z: number): number {
  const along = Math.min(Math.max(z / halfLength, -1), 1);
  return radius * Math.sqrt(1 - along * along) * (1 + 0.12 * along * (1 - along));
}

/** The skin between two places along the axis; the nose points along +z. */
export function createEnvelopeGeometry(shape: EnvelopeShape, fromZ: number, toZ: number): BufferGeometry {
  const profile = Array.from({ length: lengthwisePieces + 1 }, (_unused, piece) => {
    const z = fromZ + ((toZ - fromZ) * piece) / lengthwisePieces;
    return new Vector2(envelopeRadiusAt(shape, z), z);
  });
  const geometry = new LatheGeometry(profile, roundSides);
  // Turned about y; laid down so that its top points along +z.
  geometry.rotateX(Math.PI / 2);
  return geometry;
}
