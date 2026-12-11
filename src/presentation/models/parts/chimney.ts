// Chimneys and smokestacks. Each returns the point its smoke rises from,
// ready to hand to a SmokePlume.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createColumnGeometry } from './basicSolids';

export interface ChimneyOptions {
  /** Where the chimney's foot stands. */
  readonly at: Vec3;
  readonly height: number;
  /** Width of a brick chimney, or diameter of a round stack. */
  readonly width: number;
  readonly colour?: Color;
}

/** A square brick chimney with a brass band and a stone cap, as on cottages and sheds. */
export function addBrickChimney(assembly: ModelAssembly, chimney: ChimneyOptions): Vec3 {
  const [x, y, z] = chimney.at;
  const { width, height } = chimney;
  const capThickness = width * 0.28;
  const stack = createBevelledBoxGeometry({ width, height, depth: width }, width * 0.08);
  assembly.add(placed(stack, { at: [x, y, z] }), chimney.colour ?? palette.brick);
  const band = createBevelledBoxGeometry({ width: width * 1.08, height: width * 0.16, depth: width * 1.08 }, 0.004);
  assembly.add(placed(band, { at: [x, y + height * 0.62, z] }), palette.brass, 'metal');
  const cap = createBevelledBoxGeometry({ width: width * 1.25, height: capThickness, depth: width * 1.25 }, capThickness * 0.3);
  assembly.add(placed(cap, { at: [x, y + height, z] }), palette.stoneLight);
  const potHeight = width * 0.4;
  const pot = createColumnGeometry(width * 0.26, potHeight, width * 0.3, 8);
  assembly.add(placed(pot, { at: [x, y + height + capThickness, z] }), palette.copperDark, 'metal');
  return [x, y + height + capThickness + potHeight, z];
}

/** A tall round smokestack in riveted metal with brass bands and a flared crown. */
export function addSmokestack(assembly: ModelAssembly, stack: ChimneyOptions): Vec3 {
  const [x, y, z] = stack.at;
  const radius = stack.width / 2;
  const colour = stack.colour ?? palette.ironDark;
  assembly.add(placed(createColumnGeometry(radius * 1.25, stack.height * 0.12, radius * 1.05, 10), { at: [x, y, z] }), palette.ironDark, 'metal');
  assembly.add(placed(createColumnGeometry(radius, stack.height, radius * 0.88, 10), { at: [x, y, z] }), colour, 'metal');

  const bandCount = Math.max(2, Math.round(stack.height / (stack.width * 1.6)));
  for (let band = 1; band <= bandCount; band += 1) {
    const bandHeight = y + (stack.height * band) / (bandCount + 1);
    const radiusThere = radius - (radius * 0.12 * band) / (bandCount + 1);
    assembly.add(placed(createColumnGeometry(radiusThere * 1.1, stack.width * 0.12, radiusThere * 1.1, 10), { at: [x, bandHeight, z] }), palette.brass, 'metal');
  }

  const crownHeight = stack.width * 0.45;
  const crownBase = y + stack.height;
  assembly.add(placed(createColumnGeometry(radius * 0.88, crownHeight, radius * 1.35, 10), { at: [x, crownBase, z] }), palette.brass, 'metal');
  return [x, crownBase + crownHeight, z];
}
