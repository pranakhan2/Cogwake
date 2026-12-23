// Copper at the surface, for instancing: a jagged lump of rust-red rock
// crusted over with verdigris, a glint of raw metal where it has split.

import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed, type Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createRockMassGeometry } from '../parts/rockMass';
import { toInstancedScenery, type InstancedSceneryModel } from './InstancedSceneryModel';
import { stillSceneryMaterial } from './sceneryMaterials';

interface CopperLump {
  readonly at: Vec3;
  /** Half extents. */
  readonly size: Vec3;
  readonly seed: number;
}

const rustRocks: readonly CopperLump[] = [
  { at: [-0.03, -0.01, -0.03], size: [0.13, 0.1, 0.1], seed: 301 },
  { at: [0.11, -0.01, 0.06], size: [0.07, 0.055, 0.06], seed: 302 },
];
const greenCrusts: readonly CopperLump[] = [
  { at: [-0.05, 0.075, -0.02], size: [0.09, 0.05, 0.075], seed: 303 },
  { at: [0.05, 0.02, 0.05], size: [0.06, 0.06, 0.05], seed: 304 },
  { at: [-0.12, 0, 0.07], size: [0.05, 0.04, 0.05], seed: 305 },
  { at: [0.13, 0.035, 0.05], size: [0.045, 0.03, 0.04], seed: 306 },
];
const rawMetal: CopperLump = { at: [0.02, 0.07, 0.045], size: [0.04, 0.035, 0.035], seed: 307 };

export function createCopperOutcropScenery(): InstancedSceneryModel {
  const outcrop = new ModelAssembly({ groundShadeHeight: 0.05, facetShadeVariation: 0.14, seed: 300 });
  const addLump = (lump: CopperLump, colour: Parameters<ModelAssembly['add']>[1]) =>
    outcrop.add(placed(createRockMassGeometry({ size: lump.size, seed: lump.seed, flatBottom: true, pointCount: 13 }), { at: lump.at }), colour);
  for (const rock of rustRocks) {
    addLump(rock, palette.rustRock);
  }
  greenCrusts.forEach((crust, index) => addLump(crust, mixOf(palette.copperGreen, palette.patinaLight, index % 2 === 0 ? 0 : 0.45)));
  addLump(rawMetal, palette.copper);
  return toInstancedScenery(outcrop, stillSceneryMaterial);
}
