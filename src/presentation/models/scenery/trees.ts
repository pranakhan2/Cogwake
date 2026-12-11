// Trees for instancing: two conifers and three broadleaves, each with its
// own height and character. Foliage is built from lumpy, jittered shapes so
// crowns look grown rather than geometric, in soft, slightly desaturated
// greens that let the machinery stand out.

import { ConeGeometry } from 'three';
import type { Color } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { createSeededRandom } from '../assembly/seededRandom';
import type { SeededRandom } from '../assembly/seededRandom';
import { palette } from '../materials';
import { createColumnGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createLumpyBallGeometry, hashToSignedUnit } from '../parts/lumpyBall';
import { toInstancedScenery } from './InstancedSceneryModel';
import type { InstancedSceneryModel } from './InstancedSceneryModel';
import { swayingSceneryMaterial } from './sceneryMaterials';

export type TreeVariant = 'tallConifer' | 'youngConifer' | 'roundBroadleaf' | 'tallBroadleaf' | 'birch';
export const treeVariants: readonly TreeVariant[] = ['tallConifer', 'youngConifer', 'roundBroadleaf', 'tallBroadleaf', 'birch'];

const treeBuilders: Record<TreeVariant, (tree: ModelAssembly, random: SeededRandom) => void> = {
  tallConifer: (tree, random) => addConifer(tree, random, { height: 0.95, tierCount: 5, baseRadius: 0.2 }),
  youngConifer: (tree, random) => addConifer(tree, random, { height: 0.55, tierCount: 3, baseRadius: 0.16 }),
  roundBroadleaf: addRoundBroadleaf,
  tallBroadleaf: addTallBroadleaf,
  birch: addBirch,
};

export function createTreeScenery(variant: TreeVariant): InstancedSceneryModel {
  const tree = new ModelAssembly({ groundShadeHeight: 0.12, seed: treeVariants.indexOf(variant) + 101 });
  treeBuilders[variant](tree, createSeededRandom(treeVariants.indexOf(variant) * 31 + 7));
  return toInstancedScenery(tree, swayingSceneryMaterial);
}

interface ConiferShape {
  readonly height: number;
  readonly tierCount: number;
  readonly baseRadius: number;
}

/** Stacked, drooping tiers of needles, each a little ragged and a shade apart. */
function addConifer(tree: ModelAssembly, random: SeededRandom, shape: ConiferShape): void {
  const trunkHeight = shape.height * 0.25;
  tree.add(createColumnGeometry(0.035, trunkHeight + 0.05, 0.022, 6), palette.timberDark);
  const tierStep = (shape.height - trunkHeight) / (shape.tierCount + 0.6);
  for (let tier = 0; tier < shape.tierCount; tier += 1) {
    const share = tier / Math.max(1, shape.tierCount - 1);
    const radius = shape.baseRadius * (1 - share * 0.7) * random.between(0.88, 1.08);
    const tierHeight = tierStep * 2.1;
    const bottom = trunkHeight + tier * tierStep;
    // Lower tiers sit in shade; the crown catches the sun.
    const colour = tier % 2 === 0
      ? mixOf(palette.foliageDark, palette.forest, 0.35 + share * 0.5)
      : mixOf(palette.forest, palette.foliageLight, random.between(0.05, 0.3));
    const tilt: Vec3 = [random.around(0.1), random.between(0, 6.3), random.around(0.1)];
    tree.add(placed(createNeedleTier(radius, tierHeight, tier * 13 + 1), { at: [random.around(0.012), bottom, random.around(0.012)], turn: tilt }), colour);
  }
}

/** A cone with a ragged, drooping rim, so a tier reads as branches of needles. */
function createNeedleTier(radius: number, height: number, seed: number): ConeGeometry {
  const sides = 11;
  const tier = new ConeGeometry(radius, height, sides, 1);
  tier.translate(0, height / 2, 0);
  const positions = tier.getAttribute('position');
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const x = positions.getX(vertex);
    const y = positions.getY(vertex);
    const z = positions.getZ(vertex);
    if (y > 0.001) continue;
    const ragged = 1 + hashToSignedUnit(x, y, z, seed) * 0.24;
    // Rim points droop by differing amounts, giving the tier a soft, bough-like edge.
    const droop = -height * (0.12 + 0.16 * Math.abs(hashToSignedUnit(z, x, y, seed + 1)));
    positions.setXYZ(vertex, x * ragged, y + droop, z * ragged);
  }
  return tier;
}

/** A stout trunk with a broad, billowing crown of overlapping leafy lumps. */
function addRoundBroadleaf(tree: ModelAssembly, random: SeededRandom): void {
  const trunkTop = 0.3;
  tree.add(createColumnGeometry(0.045, trunkTop, 0.03, 6), palette.timberDark);
  tree.add(createRodGeometry([0, 0.2, 0], [0.09, 0.34, 0.02], 0.018, 5), palette.timberDark);
  tree.add(createRodGeometry([0, 0.24, 0], [-0.08, 0.36, -0.03], 0.016, 5), palette.timberDark);
  addCrown(tree, random, [
    { at: [0, 0.47, 0], radius: 0.2 },
    { at: [0.12, 0.4, 0.05], radius: 0.14 },
    { at: [-0.12, 0.41, -0.04], radius: 0.15 },
    { at: [0.02, 0.38, -0.12], radius: 0.13 },
    { at: [-0.03, 0.58, 0.04], radius: 0.13 },
  ], palette.forest);
}

/** A taller tree with an upright, oval crown, like an elm or a lime. */
function addTallBroadleaf(tree: ModelAssembly, random: SeededRandom): void {
  tree.add(createColumnGeometry(0.04, 0.42, 0.024, 6), palette.timberDark);
  addCrown(tree, random, [
    { at: [0, 0.46, 0], radius: 0.15 },
    { at: [0.03, 0.62, -0.02], radius: 0.15 },
    { at: [-0.02, 0.77, 0.02], radius: 0.11 },
    { at: [0.08, 0.52, 0.06], radius: 0.1 },
    { at: [-0.08, 0.56, -0.05], radius: 0.1 },
  ], mixOf(palette.forest, palette.foliageLight, 0.35));
}

/** A slender pale-barked birch with small, light, airy crowns. */
function addBirch(tree: ModelAssembly, random: SeededRandom): void {
  const trunkTop = 0.62;
  tree.add(createColumnGeometry(0.025, trunkTop, 0.012, 6), palette.barkPale);
  // The dark marks that make birch bark recognisable.
  for (const [height, turn] of [[0.12, 0.3], [0.24, 2.1], [0.36, 4.2], [0.47, 1.1]] as const) {
    const radiusThere = 0.025 - (0.013 * height) / trunkTop;
    const mark = createBevelledBoxGeometry({ width: 0.02, height: 0.012, depth: 0.01 }, 0.002);
    tree.add(placed(mark, { at: [Math.sin(turn) * radiusThere, height, Math.cos(turn) * radiusThere], turn: [0, turn, 0] }), palette.ironDark);
  }
  tree.add(createRodGeometry([0, 0.34, 0], [0.08, 0.46, 0.03], 0.008, 4), palette.barkPale);
  addCrown(tree, random, [
    { at: [0.0, 0.62, 0.0], radius: 0.11 },
    { at: [0.08, 0.5, 0.04], radius: 0.08 },
    { at: [-0.06, 0.48, -0.03], radius: 0.085 },
    { at: [0.02, 0.72, -0.02], radius: 0.075 },
  ], palette.foliageLight);
}

interface Lump {
  readonly at: Vec3;
  readonly radius: number;
}

/** Crown lumps this small read as round with the coarser ball; finer ones would only add triangles, twice over in the shadow pass. */
const smallLumpRadius = 0.14;

function addCrown(tree: ModelAssembly, random: SeededRandom, lumps: readonly Lump[], baseColour: Color): void {
  lumps.forEach((lump, index) => {
    const detail = lump.radius <= smallLumpRadius ? 0 : 1;
    // Upper lumps catch more sun and are a touch lighter.
    const colour = mixOf(baseColour, index % 2 === 0 ? palette.foliageLight : palette.foliageDark, random.between(0.05, 0.35));
    const leaves = createLumpyBallGeometry({ radius: lump.radius, lumpiness: 0.16, seed: index * 17 + 3, detail });
    tree.add(placed(leaves, { at: lump.at, turn: [random.around(0.4), random.between(0, 6.3), 0], scale: [1, 0.88, 1] }), colour);
  });
}
