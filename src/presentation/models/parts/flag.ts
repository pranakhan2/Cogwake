// A small flag flying from the top of a mast, in the company's red with a
// cream stripe. It is a mesh of its own whose origin is the top of the mast,
// so the fluttering material can wave it more the further it is from the
// mast (see sceneryMaterials).

import { Mesh, PlaneGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { flutteringFlagMaterial } from '../scenery/sceneryMaterials';

export interface FlagOptions {
  readonly mastTop: Vec3;
  readonly width: number;
  readonly height: number;
}

/** The flag as a mesh standing at the mast top; add it to the model beside its merged parts. */
export function createFlag(flag: FlagOptions): Mesh {
  const cloth = new ModelAssembly({ seed: 61 });
  const stripeHeight = flag.height * 0.3;
  const fieldHeight = (flag.height - stripeHeight) / 2;
  addRippledStrip(cloth, flag.width, fieldHeight, [0, -fieldHeight / 2, 0], palette.roofRed);
  addRippledStrip(cloth, flag.width, stripeHeight, [0, -fieldHeight - stripeHeight / 2, 0], palette.cream);
  addRippledStrip(cloth, flag.width, fieldHeight, [0, -flag.height + fieldHeight / 2, 0], palette.roofRed);
  const mesh = cloth.buildSingleMesh('flag', flutteringFlagMaterial);
  mesh.position.set(...flag.mastTop);
  return mesh;
}

function withFacetsTurnedAround(geometry: BufferGeometry): BufferGeometry {
  const index = geometry.getIndex();
  if (index === null) return geometry;
  for (let corner = 0; corner < index.count; corner += 3) {
    const second = index.getX(corner + 1);
    index.setX(corner + 1, index.getX(corner + 2));
    index.setX(corner + 2, second);
  }
  return geometry;
}

function addRippledStrip(assembly: ModelAssembly, width: number, height: number, leftMiddle: Vec3, colour: typeof palette.cream): void {
  const strip = new PlaneGeometry(width, height, 6, 1);
  const positions = strip.getAttribute('position');
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const along = positions.getX(vertex) + width / 2;
    positions.setZ(vertex, Math.sin((along / width) * Math.PI * 2) * width * 0.08);
  }
  strip.translate(width / 2, 0, 0);
  // A mirrored copy faces the other way, so the flag shows from both sides without a double-sided material.
  const backOfStrip = withFacetsTurnedAround(strip.clone());
  assembly.add(placed(strip, { at: leftMiddle }), colour);
  assembly.add(placed(backOfStrip, { at: leftMiddle }), colour);
}
