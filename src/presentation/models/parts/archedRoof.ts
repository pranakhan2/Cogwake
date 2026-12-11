// A barrel-vaulted roof: a thick half-round shell running front to back,
// with brass ribs, like a railway shed or a riverside warehouse.

import { ExtrudeGeometry, Shape } from 'three';
import type { BufferGeometry, Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { palette } from '../materials';

export interface ArchedRoofOptions {
  readonly centreX: number;
  readonly centreZ: number;
  /** Height where the arch springs from the walls. */
  readonly springHeight: number;
  /** Width across the arch, along x. */
  readonly span: number;
  /** Length of the vault, along z. */
  readonly length: number;
  readonly roofColour: Color;
  readonly endWallColour: Color;
  /** How tall the arch is compared with a true half circle; below 1 is flatter. */
  readonly archHeightShare?: number;
  readonly ribCount?: number;
}

const shellThickness = 0.035;

export function addArchedRoof(assembly: ModelAssembly, roof: ArchedRoofOptions): void {
  const outerRadius = roof.span / 2;
  const heightShare = roof.archHeightShare ?? 0.75;
  const flatten = (geometry: BufferGeometry): BufferGeometry => geometry.scale(1, heightShare, 1);

  const shell = flatten(createArchGeometry(outerRadius, outerRadius - shellThickness, roof.length));
  assembly.add(placed(shell, { at: [roof.centreX, roof.springHeight, roof.centreZ] }), roof.roofColour);

  const endWalls = flatten(createArchGeometry(outerRadius - shellThickness * 0.5, 0, roof.length - shellThickness * 2));
  assembly.add(placed(endWalls, { at: [roof.centreX, roof.springHeight, roof.centreZ] }), roof.endWallColour);

  const ribCount = roof.ribCount ?? 3;
  for (let rib = 0; rib < ribCount; rib += 1) {
    const along = -roof.length / 2 + shellThickness + ((roof.length - shellThickness * 2) * rib) / Math.max(1, ribCount - 1);
    const ribGeometry = flatten(createArchGeometry(outerRadius + 0.012, outerRadius - 0.004, 0.022));
    assembly.add(placed(ribGeometry, { at: [roof.centreX, roof.springHeight, roof.centreZ + along] }), palette.brass, 'metal');
  }
}

/** A half ring (or half disc when the inner radius is 0) standing on y = 0, extruded along z and centred. */
function createArchGeometry(outerRadius: number, innerRadius: number, length: number): BufferGeometry {
  const arch = new Shape();
  arch.moveTo(outerRadius, 0);
  arch.absarc(0, 0, outerRadius, 0, Math.PI, false);
  if (innerRadius > 0) {
    arch.lineTo(-innerRadius, 0);
    arch.absarc(0, 0, innerRadius, Math.PI, 0, true);
  }
  arch.closePath();
  const geometry = new ExtrudeGeometry(arch, { depth: length, bevelEnabled: false, curveSegments: 5 });
  geometry.translate(0, 0, -length / 2);
  return geometry;
}
