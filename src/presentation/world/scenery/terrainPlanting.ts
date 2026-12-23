// What grows on each kind of ground, tile by tile. Forests are dense with
// trees and undergrowth; open grass has groves and copses where a slow
// "grove" noise runs high and wild-flower meadows where a "meadow" noise
// does, so trees and flowers gather in natural clusters instead of being
// sprinkled evenly; rock carries boulders and scrub; beaches collect
// driftwood, pebbles, dune grass and reeds at the water's edge; marsh is thick
// with reeds; red rock is strewn with stones and hardly grows a thing;
// the high heath is all flowers and grass, to the edge of its cliffs; fertile soil is laid out in crop fields.

import type { TerrainKind } from '../../../game-data';
import { rockVariants, type PlantVariant, type RockVariant, type TreeVariant } from '../../models';
import type { OpenGround } from '../openGround';
import { layeredNoise, smoothStep } from '../seededNoise';
import type { SceneryKind } from './sceneryKinds';

/** Where in its tile a planting goes. */
export type PlantingSpot = 'anywhere' | 'wholeTile' | 'waterline';

export interface Planting {
  readonly kind: SceneryKind;
  readonly spot: PlantingSpot;
}

/** What the planter knows about one tile. */
export interface TileSurroundings {
  readonly terrain: TerrainKind;
  /** What grass is like on this tile's island. */
  readonly openGround: OpenGround;
  readonly column: number;
  readonly row: number;
  readonly seed: number;
  /** Repeatable fractions in [0, 1) for this tile. */
  readonly random: () => number;
}

/** Forest leans to conifers with broadleaves mixed in; weights sum to 1. */
const forestTreeMix: readonly (readonly [TreeVariant, number])[] = [
  ['tallConifer', 0.32],
  ['youngConifer', 0.2],
  ['roundBroadleaf', 0.24],
  ['tallBroadleaf', 0.14],
  ['birch', 0.1],
];
const groveTreeMix: readonly (readonly [TreeVariant, number])[] = [
  ['roundBroadleaf', 0.42],
  ['birch', 0.22],
  ['tallBroadleaf', 0.2],
  ['youngConifer', 0.16],
];

/** Groves and meadows are a few tiles across. */
const groveSizeTiles = 3.5;
const meadowSizeTiles = 3;
const reedBedSizeTiles = 2.5;
/** Even in the open, the odd lone tree stands about. */
const loneTreeChance = 0.04;
const groveTreeChance = 0.75;
/** Share of fields around farms still young and green; the rest are ripe. */
const youngFieldShare = 0.3;

export function plantingsFor(tile: TileSurroundings): Planting[] {
  switch (tile.terrain) {
    case 'forest':
      return forestPlantings(tile.random);
    case 'grass':
      return openGroundPlantings(tile);
    case 'rock':
      return rockPlantings(tile.random);
    case 'ironOreDeposit':
      return [
        { kind: { category: 'oreOutcrop' }, spot: 'anywhere' },
        ...maybe(tile.random() < 0.5, rock(pickRock(tile.random()))),
        ...maybe(tile.random() < 0.4, plant('tallGrass')),
      ];
    case 'coalSeam':
      return [
        { kind: { category: 'coalOutcrop' }, spot: 'anywhere' },
        ...maybe(tile.random() < 0.7, { kind: { category: 'coalOutcrop' }, spot: 'anywhere' }),
        ...maybe(tile.random() < 0.3, rock(pickRock(tile.random()))),
      ];
    case 'clayBed':
      return [
        { kind: { category: 'clayOutcrop' }, spot: 'anywhere' },
        ...maybe(tile.random() < 0.6, { kind: { category: 'clayOutcrop' }, spot: 'anywhere' }),
        ...maybe(tile.random() < 0.2, plant('reedBed')),
      ];
    case 'copperLode':
      return [
        { kind: { category: 'copperOutcrop' }, spot: 'anywhere' },
        ...maybe(tile.random() < 0.7, { kind: { category: 'copperOutcrop' }, spot: 'anywhere' }),
      ];
    case 'aetherVein':
      return [
        { kind: { category: 'aetherOutcrop' }, spot: 'anywhere' },
        ...maybe(tile.random() < 0.7, { kind: { category: 'aetherOutcrop' }, spot: 'anywhere' }),
        ...maybe(tile.random() < 0.4, plant('tallGrass')),
      ];
    case 'fertileSoil':
      return [fieldPlanting(tile)];
    case 'shore':
      return shorePlantings(tile.random);
    case 'cliff':
      return cliffEdgePlantings(tile.random);
    case 'ocean':
      return [];
  }
}

function forestPlantings(random: () => number): Planting[] {
  const treeCount = 4 + Math.floor(random() * 3);
  return [
    ...repeat(treeCount, () => tree(pickWeighted(forestTreeMix, random()))),
    ...maybe(random() < 0.45, plant('roundBush')),
    ...maybe(random() < 0.35, plant('tallGrass')),
  ];
}

function openGroundPlantings(tile: TileSurroundings): Planting[] {
  switch (tile.openGround) {
    case 'meadow':
      return grassPlantings(tile);
    case 'scrub':
      return scrubPlantings(tile.random);
    case 'marsh':
      return marshPlantings(tile);
    case 'redRock':
      return redRockPlantings(tile.random);
    case 'heath':
      return heathPlantings(tile.random);
  }
}

function grassPlantings(tile: TileSurroundings): Planting[] {
  const { random } = tile;
  const groveness = smoothStep(0.0, 0.5, layeredNoise(tile.seed + 1301, tile.column, tile.row, groveSizeTiles, 2));
  const meadowness = smoothStep(0.05, 0.5, layeredNoise(tile.seed + 1307, tile.column, tile.row, meadowSizeTiles, 2));
  const treeChance = loneTreeChance + groveTreeChance * groveness;
  const treeCount = random() < treeChance ? 1 + Math.floor(random() * 2.6 * groveness) : 0;
  return [
    ...repeat(treeCount, () => tree(pickWeighted(groveTreeMix, random()))),
    ...maybe(random() < 0.12 + 0.4 * groveness, plant(random() < 0.3 ? 'floweringBush' : 'roundBush')),
    ...maybe(random() < 0.75, plant('tallGrass')),
    ...maybe(random() < 0.45, plant('tallGrass')),
    ...repeat(random() < 0.08 + 0.7 * meadowness ? 1 + Math.floor(random() * 2) : 0, () => plant('meadowFlowers')),
    ...maybe(random() < 0.03, rock(pickRock(random()))),
  ];
}

/** Sparse: a tuft or two, a stunted bush now and then, stones, and hardly a tree. */
function scrubPlantings(random: () => number): Planting[] {
  return [
    ...maybe(random() < 0.02, tree('youngConifer')),
    ...maybe(random() < 0.1, plant('roundBush')),
    ...maybe(random() < 0.45, plant('tallGrass')),
    ...maybe(random() < 0.12, rock(pickRock(random()))),
  ];
}

/** Reeds in thick beds with open, wet turf between, and next to no trees. */
function marshPlantings(tile: TileSurroundings): Planting[] {
  const { random } = tile;
  const reediness = smoothStep(-0.15, 0.35, layeredNoise(tile.seed + 1319, tile.column, tile.row, reedBedSizeTiles, 2));
  return [
    ...maybe(random() < 0.015, tree('birch')),
    ...repeat(Math.round(reediness * (2 + random() * 2)), () => plant('reedBed')),
    ...maybe(random() < 0.4, plant('reeds')),
    ...maybe(random() < 0.6, plant('tallGrass')),
    ...maybe(random() < 0.06, plant('roundBush')),
  ];
}

/** Stones, a tuft in a crack, and a bent little pine where one has found a foothold. */
function redRockPlantings(random: () => number): Planting[] {
  return [
    ...maybe(random() < 0.03, tree('youngConifer')),
    ...maybe(random() < 0.22, plant('tallGrass')),
    ...maybe(random() < 0.16, rock(pickRock(random()))),
  ];
}

/** High and windy: flowers and tufts everywhere, a low bush in a lee, and one pine in a while that has stopped arguing. */
function heathPlantings(random: () => number): Planting[] {
  return [
    ...maybe(random() < 0.02, tree('youngConifer')),
    ...maybe(random() < 0.6, plant('meadowFlowers')),
    ...maybe(random() < 0.35, plant('meadowFlowers')),
    ...maybe(random() < 0.6, plant('tallGrass')),
    ...maybe(random() < 0.1, plant('floweringBush')),
    ...maybe(random() < 0.06, rock(pickRock(random()))),
  ];
}

/** Loose stones along the drop, and grass leaning over to look. */
function cliffEdgePlantings(random: () => number): Planting[] {
  return [...maybe(random() < 0.45, rock(pickRock(random()))), ...maybe(random() < 0.4, plant('tallGrass'))];
}

function rockPlantings(random: () => number): Planting[] {
  return [
    ...repeat(3 + Math.floor(random() * 2), () => rock(pickRock(random()))),
    ...maybe(random() < 0.35, plant('roundBush')),
    ...maybe(random() < 0.5, plant('tallGrass')),
  ];
}

function shorePlantings(random: () => number): Planting[] {
  return [
    ...maybe(random() < 0.16, { kind: { category: 'shore', variant: 'driftwood' }, spot: 'anywhere' }),
    ...maybe(random() < 0.3, { kind: { category: 'shore', variant: 'pebbles' }, spot: 'anywhere' }),
    ...maybe(random() < 0.35, plant('tallGrass')),
    ...maybe(random() < 0.4, { kind: { category: 'plant', variant: 'reeds' }, spot: 'waterline' }),
  ];
}

/** Whole fields share a ripeness across a few tiles, as a farmer sows them. */
function fieldPlanting(tile: TileSurroundings): Planting {
  const youngness = 0.5 + 0.5 * layeredNoise(tile.seed + 1409, tile.column, tile.row, 2.2, 1);
  const variant = youngness < youngFieldShare ? 'youngGrain' : 'ripeGrain';
  return { kind: { category: 'crops', variant }, spot: 'wholeTile' };
}

function tree(variant: TreeVariant): Planting {
  return { kind: { category: 'tree', variant }, spot: 'anywhere' };
}

function rock(variant: RockVariant): Planting {
  return { kind: { category: 'rock', variant }, spot: 'anywhere' };
}

function plant(variant: PlantVariant): Planting {
  return { kind: { category: 'plant', variant }, spot: 'anywhere' };
}

function maybe(condition: boolean, planting: Planting): Planting[] {
  return condition ? [planting] : [];
}

function repeat<Item>(count: number, make: () => Item): Item[] {
  return Array.from({ length: count }, make);
}

function pickRock(fraction: number): RockVariant {
  return rockVariants[Math.floor(fraction * rockVariants.length)] ?? 'boulder';
}

function pickWeighted<Choice>(choices: readonly (readonly [Choice, number])[], fraction: number): Choice {
  let remaining = fraction;
  for (const [choice, weight] of choices) {
    remaining -= weight;
    if (remaining < 0) {
      return choice;
    }
  }
  const [lastChoice] = choices[choices.length - 1] ?? [];
  if (lastChoice === undefined) {
    throw new Error('pickWeighted needs at least one choice');
  }
  return lastChoice;
}
