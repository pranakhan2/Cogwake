// A riveted boiler drum: a fat cylinder with brass bands and domed ends.
// Locomotives lie it along z; engine houses and smelters stand it upright.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed, quarterTurn } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBallGeometry, createColumnGeometry } from './basicSolids';

export interface BoilerOptions {
  /** Centre of the drum. */
  readonly centre: Vec3;
  readonly radius: number;
  readonly length: number;
  readonly lies: 'alongZ' | 'alongX' | 'upright';
  readonly colour?: Color;
  readonly bandCount?: number;
}

export function addBoiler(assembly: ModelAssembly, boiler: BoilerOptions): void {
  const turn = turnFor(boiler.lies);
  const [x, y, z] = boiler.centre;
  const halfLength = boiler.length / 2;
  const sides = 12;

  const drum = createColumnGeometry(boiler.radius, boiler.length, boiler.radius, sides);
  drum.translate(0, -halfLength, 0);
  assembly.add(placed(drum, { at: [x, y, z], turn }), boiler.colour ?? palette.copper, 'metal');

  const bandCount = boiler.bandCount ?? 3;
  for (let band = 1; band <= bandCount; band += 1) {
    const along = -halfLength + (boiler.length * band) / (bandCount + 1);
    const ring = createColumnGeometry(boiler.radius * 1.06, boiler.radius * 0.18, boiler.radius * 1.06, sides);
    ring.translate(0, along - boiler.radius * 0.09, 0);
    assembly.add(placed(ring, { at: [x, y, z], turn }), palette.brass, 'metal');
  }

  for (const end of [-1, 1]) {
    const cap = createBallGeometry(boiler.radius * 0.98, 1);
    cap.scale(1, 0.35, 1);
    cap.translate(0, end * halfLength, 0);
    assembly.add(placed(cap, { at: [x, y, z], turn }), palette.copperDark, 'metal');
  }
}

function turnFor(lies: BoilerOptions['lies']): Vec3 {
  if (lies === 'alongZ') return [quarterTurn, 0, 0];
  if (lies === 'alongX') return [0, 0, quarterTurn];
  return [0, 0, 0];
}
