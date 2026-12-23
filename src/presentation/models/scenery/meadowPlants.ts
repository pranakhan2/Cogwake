// Small plants for instancing in their hundreds: round bushes, clumps of
// tall grass, patches of wild flowers, reeds at the water's edge and the
// thick reed beds of a marsh. They
// fill the open ground between trees and buildings so the land reads as a
// living meadow rather than a bare green board. Like trees they sway in the
// shared breeze.

import { ConeGeometry, OctahedronGeometry } from 'three';
import type { Color } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { createSeededRandom, type SeededRandom } from '../assembly/seededRandom';
import { palette } from '../materials';
import { createColumnGeometry } from '../parts/basicSolids';
import { createLumpyBallGeometry } from '../parts/lumpyBall';
import { toInstancedScenery } from './InstancedSceneryModel';
import type { InstancedSceneryModel } from './InstancedSceneryModel';
import { swayingSceneryMaterial } from './sceneryMaterials';

export type PlantVariant = 'roundBush' | 'floweringBush' | 'tallGrass' | 'meadowFlowers' | 'reeds' | 'reedBed';
export const plantVariants: readonly PlantVariant[] = ['roundBush', 'floweringBush', 'tallGrass', 'meadowFlowers', 'reeds', 'reedBed'];

const blossomColours = {
  white: palette.cream,
  yellow: palette.wheat.clone().offsetHSL(0, 0.15, 0.05),
  pink: palette.roofRed.clone().offsetHSL(0.97, -0.05, 0.22),
  lilac: palette.clothBlue.clone().offsetHSL(0.08, 0.1, 0.25),
} as const;

const plantBuilders: Record<PlantVariant, (plant: ModelAssembly, random: SeededRandom) => void> = {
  roundBush: (plant, random) => addBush(plant, random, null),
  floweringBush: (plant, random) => addBush(plant, random, blossomColours.pink),
  tallGrass: addTallGrass,
  meadowFlowers: addMeadowFlowers,
  reeds: addReeds,
  reedBed: addReedBed,
};

export function createPlantScenery(variant: PlantVariant): InstancedSceneryModel {
  const plant = new ModelAssembly({ groundShadeHeight: 0.05, facetShadeVariation: 0.05, seed: plantVariants.indexOf(variant) + 301 });
  plantBuilders[variant](plant, createSeededRandom(plantVariants.indexOf(variant) * 37 + 11));
  return toInstancedScenery(plant, swayingSceneryMaterial);
}

/** A low, rounded shrub of a few leafy lumps, sometimes dotted with blossom. */
function addBush(plant: ModelAssembly, random: SeededRandom, blossom: Color | null): void {
  const lumps = [
    { at: [0, 0.05, 0], radius: 0.075 },
    { at: [0.06, 0.04, 0.03], radius: 0.055 },
    { at: [-0.055, 0.035, -0.02], radius: 0.06 },
  ] as const;
  lumps.forEach((lump, index) => {
    // Only the main lump needs the finer facets; the smaller ones read as round enough with fewer.
    const leaves = createLumpyBallGeometry({ radius: lump.radius, lumpiness: 0.2, seed: index * 13 + 5, detail: index === 0 ? 1 : 0 });
    const colour = mixOf(palette.forest, index === 0 ? palette.foliageLight : palette.foliageDark, random.between(0.15, 0.45));
    plant.add(placed(leaves, { at: lump.at, scale: [1, 0.8, 1] }), colour);
  });
  if (blossom === null) return;
  for (let flower = 0; flower < 9; flower += 1) {
    const around = random.between(0, Math.PI * 2);
    const height = random.between(0.04, 0.1);
    const reach = 0.07 * Math.sqrt(1 - ((height - 0.05) / 0.07) ** 2);
    plant.add(placed(new OctahedronGeometry(0.012), { at: [Math.cos(around) * reach, height, Math.sin(around) * reach] }), mixOf(blossom, palette.cream, random.between(0, 0.4)));
  }
}

/** A clump of long grass blades fanning out from one root, lighter at their tips. */
function addTallGrass(plant: ModelAssembly, random: SeededRandom): void {
  const bladeCount = 7;
  for (let blade = 0; blade < bladeCount; blade += 1) {
    const around = (blade / bladeCount) * Math.PI * 2 + random.around(0.3);
    const height = random.between(0.06, 0.1);
    // Open-ended: the base of a blade is in the ground and never seen.
    const leaf = new ConeGeometry(0.01, height, 3, 1, true);
    leaf.translate(0, height / 2, 0);
    leaf.rotateX(random.between(0.2, 0.5));
    leaf.rotateY(around);
    const colour = mixOf(palette.grass, blade % 3 === 0 ? palette.hay : palette.forest, random.between(0.1, 0.45));
    plant.add(placed(leaf, { at: [Math.cos(around) * 0.01, 0, Math.sin(around) * 0.01] }), colour);
  }
}

/**
 * A loose patch of wild flowers just above the grass: white, yellow and a
 * touch of lilac. Stems are too fine to see, and each bloom is a low open
 * pyramid, since its underside is never seen from the camera's height.
 */
function addMeadowFlowers(plant: ModelAssembly, random: SeededRandom): void {
  const colours = [blossomColours.white, blossomColours.yellow, blossomColours.white, blossomColours.lilac, blossomColours.yellow];
  for (let flower = 0; flower < 14; flower += 1) {
    const around = random.between(0, Math.PI * 2);
    const reach = 0.1 * Math.sqrt(random.next());
    const x = Math.cos(around) * reach;
    const z = Math.sin(around) * reach;
    const height = random.between(0.025, 0.045);
    const bloom = colours[flower % colours.length] ?? blossomColours.white;
    const bloomHeight = 0.008;
    const bloomShape = new ConeGeometry(0.011, bloomHeight, 4, 1, true);
    plant.add(placed(bloomShape, { at: [x, height + bloomHeight / 2, z], turn: [0, around, 0] }), bloom);
  }
}

/** Upright reeds with brown seed heads, as they grow along calm, shallow shores. */
function addReeds(plant: ModelAssembly, random: SeededRandom): void {
  for (let reed = 0; reed < 11; reed += 1) {
    const around = random.between(0, Math.PI * 2);
    const reach = 0.06 * Math.sqrt(random.next());
    const height = random.between(0.1, 0.17);
    const x = Math.cos(around) * reach;
    const z = Math.sin(around) * reach;
    const stem = new ConeGeometry(0.006, height, 3, 1, true);
    stem.translate(0, height / 2, 0);
    stem.rotateZ(random.around(0.15));
    plant.add(placed(stem, { at: [x, 0, z] }), mixOf(palette.grass, palette.hay, random.between(0, 0.5)));
    if (reed % 3 === 0) {
      plant.add(placed(createColumnGeometry(0.007, 0.03, 0.006, 5), { at: [x, height * 0.75, z] }), palette.timberDark);
    }
  }
}

const reedBedStemCount = 15;
const reedBedReach = 0.17;

/** A stand of tall reeds, dense in the middle, straw-pale at the tips with a feathery brown plume here and there. */
function addReedBed(plant: ModelAssembly, random: SeededRandom): void {
  for (let reed = 0; reed < reedBedStemCount; reed += 1) {
    const around = random.between(0, Math.PI * 2);
    const share = Math.sqrt(random.next());
    const height = random.between(0.2, 0.32) * (1 - 0.35 * share);
    const x = Math.cos(around) * share * reedBedReach;
    const z = Math.sin(around) * share * reedBedReach;
    const stem = new ConeGeometry(0.014, height, 3, 1, true);
    stem.translate(0, height / 2, 0);
    stem.rotateZ(random.around(0.16));
    plant.add(placed(stem, { at: [x, 0, z] }), mixOf(palette.grass, palette.hay, random.between(0.25, 0.85)));
    if (reed % 4 === 0) {
      plant.add(placed(createColumnGeometry(0.011, 0.05, 0.005, 5), { at: [x, height * 0.82, z] }), palette.timber);
    }
  }
}
