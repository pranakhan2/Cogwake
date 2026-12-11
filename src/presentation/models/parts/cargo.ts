// Crates, barrels and sacks: the clutter that makes a storehouse or quay
// look busy and tells the player goods are moving.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createColumnGeometry } from './basicSolids';

/** A wooden crate with darker battens across its faces. */
export function addCrate(assembly: ModelAssembly, at: Vec3, size: number, turnAboutY = 0, colour: Color = palette.timberLight): void {
  const turn: Vec3 = [0, turnAboutY, 0];
  assembly.add(placed(createBevelledBoxGeometry({ width: size, height: size, depth: size }, size * 0.08), { at, turn }), colour);
  const batten = size * 0.14;
  for (const height of [0.12, 0.88]) {
    const band = createBevelledBoxGeometry({ width: size * 1.04, height: batten, depth: size * 1.04 }, batten * 0.2);
    assembly.add(placed(band, { at: [at[0], at[1] + size * height - batten / 2, at[2]], turn }), palette.timberDark);
  }
}

/** A barrel with brass hoops, standing upright. */
export function addBarrel(assembly: ModelAssembly, at: Vec3, height: number, colour: Color = palette.timber): void {
  const radius = height * 0.36;
  const [x, y, z] = at;
  // Two tapered halves give the barrel its belly.
  assembly.add(placed(createColumnGeometry(radius * 0.84, height / 2, radius, 9), { at: [x, y, z] }), colour);
  assembly.add(placed(createColumnGeometry(radius, height / 2, radius * 0.84, 9), { at: [x, y + height / 2, z] }), colour);
  for (const hoopHeight of [0.15, 0.78]) {
    const hoopRadius = radius * 0.95;
    assembly.add(placed(createColumnGeometry(hoopRadius, height * 0.07, hoopRadius, 9), { at: [x, y + height * hoopHeight, z] }), palette.brass, 'metal');
  }
}

/** A plump sack of grain or flour. */
export function addSack(assembly: ModelAssembly, at: Vec3, size: number, turnAboutY = 0): void {
  const body = createBevelledBoxGeometry({ width: size, height: size * 0.75, depth: size * 0.7 }, size * 0.25);
  assembly.add(placed(body, { at, turn: [0, turnAboutY, 0] }), palette.sand);
  const tie = createColumnGeometry(size * 0.16, size * 0.22, size * 0.08, 6);
  assembly.add(placed(tie, { at: [at[0], at[1] + size * 0.72, at[2]] }), palette.sand);
}
