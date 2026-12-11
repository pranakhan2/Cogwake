// Rocks and iron-ore outcrops for instancing. Each is a few craggy convex
// lumps in warm greys, half sunk into the ground; ore outcrops show chunks
// of rust-red ore breaking through the stone.

import { ConeGeometry } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createRockMassGeometry } from '../parts/rockMass';
import { toInstancedScenery } from './InstancedSceneryModel';
import type { InstancedSceneryModel } from './InstancedSceneryModel';
import { stillSceneryMaterial } from './sceneryMaterials';

export type RockVariant = 'boulder' | 'flatSlab' | 'rockCluster';
export const rockVariants: readonly RockVariant[] = ['boulder', 'flatSlab', 'rockCluster'];

interface RockPiece {
  readonly at: Vec3;
  /** Half extents. */
  readonly size: Vec3;
  readonly seed: number;
  /** 0 is the guide's rock grey; 1 is the darker stone. */
  readonly darkness: number;
}

const rockPiecesByVariant: Record<RockVariant, readonly RockPiece[]> = {
  boulder: [
    { at: [0, 0, 0], size: [0.14, 0.1, 0.12], seed: 211, darkness: 0.2 },
    { at: [0.13, 0, 0.07], size: [0.045, 0.03, 0.04], seed: 212, darkness: 0.5 },
  ],
  flatSlab: [
    { at: [0, 0, 0], size: [0.17, 0.045, 0.12], seed: 221, darkness: 0.1 },
    { at: [-0.12, 0, 0.1], size: [0.05, 0.025, 0.04], seed: 222, darkness: 0.4 },
  ],
  rockCluster: [
    { at: [-0.04, 0, -0.02], size: [0.1, 0.12, 0.09], seed: 231, darkness: 0.35 },
    { at: [0.09, 0, 0.05], size: [0.07, 0.06, 0.065], seed: 232, darkness: 0 },
    { at: [-0.06, 0, 0.1], size: [0.05, 0.035, 0.045], seed: 233, darkness: 0.6 },
  ],
};

export function createRockScenery(variant: RockVariant): InstancedSceneryModel {
  const rocks = new ModelAssembly({ groundShadeHeight: 0.06, facetShadeVariation: 0.1, seed: rockVariants.indexOf(variant) + 201 });
  for (const piece of rockPiecesByVariant[variant]) addRock(rocks, piece);
  return toInstancedScenery(rocks, stillSceneryMaterial);
}

export function createIronOreOutcropScenery(): InstancedSceneryModel {
  const outcrop = new ModelAssembly({ groundShadeHeight: 0.06, facetShadeVariation: 0.08, seed: 241 });
  addRock(outcrop, { at: [-0.03, 0, -0.03], size: [0.13, 0.11, 0.1], seed: 242, darkness: 0.55 });
  addRock(outcrop, { at: [0.1, 0, 0.06], size: [0.06, 0.05, 0.06], seed: 243, darkness: 0.3 });
  const oreChunks: readonly { at: Vec3; size: Vec3; seed: number }[] = [
    { at: [0.03, 0.04, 0.06], size: [0.055, 0.055, 0.05], seed: 244 },
    { at: [-0.1, 0.02, 0.06], size: [0.045, 0.045, 0.045], seed: 245 },
    { at: [-0.03, 0.1, -0.03], size: [0.05, 0.045, 0.045], seed: 246 },
    { at: [0.15, 0.0, -0.05], size: [0.04, 0.035, 0.035], seed: 247 },
  ];
  oreChunks.forEach((chunk, index) => {
    const colour = mixOf(palette.oreRust, palette.copperDark, index % 2 === 0 ? 0 : 0.4);
    outcrop.add(placed(createRockMassGeometry({ size: chunk.size, seed: chunk.seed, pointCount: 12 }), { at: chunk.at }), colour);
  });
  return toInstancedScenery(outcrop, stillSceneryMaterial);
}

function addRock(assembly: ModelAssembly, piece: RockPiece): void {
  const geometry = createRockMassGeometry({ size: piece.size, seed: piece.seed, flatBottom: true, pointCount: 20 });
  // Sink each rock a little so it grows out of the ground instead of sitting on it.
  geometry.translate(0, -piece.size[1] * 0.25, 0);
  assembly.add(placed(geometry, { at: piece.at }), mixOf(palette.rock, palette.stoneDark, piece.darkness));
  addGrassTuft(assembly, [piece.at[0] + piece.size[0] * 0.8, 0, piece.at[2] + piece.size[2] * 0.6], piece.seed);
}

/** A few blades of grass at a rock's foot, so it sits in the meadow rather than on it. */
function addGrassTuft(assembly: ModelAssembly, at: Vec3, seed: number): void {
  for (let blade = 0; blade < 4; blade += 1) {
    const around = seed * 0.7 + blade * 1.7;
    const height = 0.035 + (blade % 2) * 0.015;
    const grassBlade = new ConeGeometry(0.008, height, 3);
    grassBlade.translate(0, height / 2, 0);
    grassBlade.rotateX(0.35);
    grassBlade.rotateY(around);
    const colour = mixOf(palette.grass, palette.forest, (blade % 3) * 0.3);
    assembly.add(placed(grassBlade, { at: [at[0] + Math.cos(around) * 0.01, 0, at[2] + Math.sin(around) * 0.01] }), colour);
  }
}
