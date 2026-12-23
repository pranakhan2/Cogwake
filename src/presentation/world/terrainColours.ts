// The colour of the ground at every sample: grass, scrub, marsh, red
// rock, forest floor, rock, soil, ore, coal, clay and copper blended by their weights, sand along the coast, darker wet sand at
// the waterline, bare rock on steep slopes, and a little noise so no two
// patches of grass are quite the same green. Steep banks too steep for track
// show layered rock, so a cliff reads as a cliff. Hollows are shaded a touch
// darker and crests a touch lighter, which makes gentle relief read even
// from far out where the sun alone barely shows it. When the ground is
// graded under new track or roads, only the samples that changed are recoloured.

import { Color } from 'three';
import type { GroundField } from './GroundField';
import { forEachSample, sampleX, sampleZ } from './groundSampleGrid';
import { layeredNoise, smoothStep } from './seededNoise';

/** Nature is soft and a little desaturated so the machinery stands out (docs/ART_GUIDE.md). */
const groundPalette = {
  grass: new Color('#88a85f'),
  lushGrass: new Color('#76a05e'),
  drierGrass: new Color('#bdb57c'),
  /** A slightly blue-green meadow tone for gentle variation across open grass. */
  coolGrass: new Color('#7fa478'),
  forestFloor: new Color('#5a7a42'),
  rock: new Color('#958d7a'),
  paleRock: new Color('#ada48e'),
  /** The darker bands of rock strata on a cliff face. */
  cliffShadow: new Color('#6f6658'),
  /** Warm tilled earth, close in tone to ripe crops so fields read as one patch. */
  soil: new Color('#b49c62'),
  ore: new Color('#94583a'),
  /** Slate-dark earth where the coal seams come to the surface. */
  coal: new Color('#3d3c40'),
  /** The thin, dry turf of a barren island. */
  scrub: new Color('#8f8a68'),
  /** Sodden turf, and the dark pools that stand in its hollows. */
  marsh: new Color('#76875a'),
  marshPool: new Color('#4c6a63'),
  /** Slick clay, warm where it has dried and dark where it is wet. */
  clay: new Color('#b9805a'),
  wetClay: new Color('#8d5a40'),
  /** Bare rust-red rock, and the verdigris that streaks it. */
  redRock: new Color('#a4664a'),
  verdigris: new Color('#6fa38c'),
  /** Copper lodes at the surface: green crust over raw metal. */
  copper: new Color('#4a9580'),
  rawCopper: new Color('#b06a43'),
  sand: new Color('#e3cf9b'),
  wetSand: new Color('#b9a476'),
  seabed: new Color('#6f8a72'),
};

/** Where sand gives way to grass, in tiles from the water's edge. */
const sandInlandReachTiles = 0.75;
/** Share of the pools' colour that shows in the wettest hollows of a marsh. */
const marshPoolStrength = 0.75;
/** Share of the verdigris that shows in the greenest streaks of red rock. */
const verdigrisStrength = 0.6;
/** Share of raw metal that shows through the crust of a copper lode. */
const rawCopperStrength = 0.55;
/** Ground steeper than this rise per tile shows bare rock. */
const bareRockSlope = 0.55;
/** Most grass that rocky ground lets through, in its greenest hollows. */
const rockMossCover = 0.45;

/** Ground steeper than this is a cliff face and shows its rock in layers. */
const cliffSlope = 1.2;
/** Height of one band of rock strata on a cliff face. */
const strataBandHeight = 0.07;

/** Linear RGB triples, three per sample, ready for a vertex colour attribute. */
export function computeGroundColours(field: GroundField, seed: number): Float32Array {
  const colours = new Float32Array(field.heights.length * 3);
  forEachSample(field.grid, (index, x, z) => writeSampleColour(field, seed, index, x, z, colours));
  return colours;
}

/** Recolours just these samples (and their close neighbours, whose slope and shading they change). */
export function recolourSamples(field: GroundField, seed: number, changedIndices: readonly number[], colours: Float32Array): void {
  const { grid } = field;
  const reachSamples = 3;
  const toRecolour = new Set<number>();
  for (const index of changedIndices) {
    const column = index % grid.columnCount;
    const row = Math.floor(index / grid.columnCount);
    for (let rowOffset = -reachSamples; rowOffset <= reachSamples; rowOffset += 1) {
      for (let columnOffset = -reachSamples; columnOffset <= reachSamples; columnOffset += 1) {
        const neighbourColumn = column + columnOffset;
        const neighbourRow = row + rowOffset;
        if (neighbourColumn >= 0 && neighbourRow >= 0 && neighbourColumn < grid.columnCount && neighbourRow < grid.rowCount) {
          toRecolour.add(neighbourRow * grid.columnCount + neighbourColumn);
        }
      }
    }
  }
  for (const index of toRecolour) {
    writeSampleColour(field, seed, index, sampleX(grid, index % grid.columnCount), sampleZ(grid, Math.floor(index / grid.columnCount)), colours);
  }
}

const sampleColour = new Color();
const marshColour = new Color();
const clayColour = new Color();
const redRockColour = new Color();
const copperColour = new Color();

function writeSampleColour(field: GroundField, seed: number, index: number, x: number, z: number, colours: Float32Array): void {
  const colour = sampleColour;
  const coastDistance = field.signedCoastDistance[index] ?? 0;
  if (coastDistance >= 0) {
    landColour(field, seed, index, x, z, coastDistance, colour);
  } else {
    seabedColour(seed, x, z, -coastDistance, colour);
  }
  colour.multiplyScalar(reliefShade(field, x, z));
  colours[index * 3] = colour.r;
  colours[index * 3 + 1] = colour.g;
  colours[index * 3 + 2] = colour.b;
}

function landColour(field: GroundField, seed: number, index: number, x: number, z: number, coastDistance: number, colour: Color): void {
  const weights = field.terrainWeights;
  const dryness = smoothStep(-0.3, 0.7, layeredNoise(seed + 809, x, z, 5));
  const lushness = smoothStep(-0.2, 0.6, layeredNoise(seed + 853, x, z, 2.5));
  const coolness = smoothStep(-0.4, 0.6, layeredNoise(seed + 877, x, z, 3.5));
  colour.copy(groundPalette.grass).lerp(groundPalette.lushGrass, lushness * 0.6).lerp(groundPalette.coolGrass, coolness * 0.5).lerp(groundPalette.drierGrass, dryness * 0.4);
  colour.lerp(groundPalette.scrub, (weights.scrub[index] ?? 0) * 0.8);
  // One slow noise wets both the marsh and the clay beds, so pools run on from one into the other.
  const wetness = smoothStep(0.05, 0.45, layeredNoise(seed + 1409, x, z, 1.7));
  colour.lerp(marshColour.copy(groundPalette.marsh).lerp(groundPalette.marshPool, wetness * marshPoolStrength), (weights.marsh[index] ?? 0) * 0.85);
  // Green streaks gather along slow bands, as rain runs down the rock, and thicken over the lodes.
  const greenness = smoothStep(0.1, 0.5, layeredNoise(seed + 1511, x, z, 1.5));
  colour.lerp(redRockColour.copy(groundPalette.redRock).lerp(groundPalette.verdigris, greenness * verdigrisStrength), (weights.redRock[index] ?? 0) * 0.9);
  colour.lerp(groundPalette.forestFloor, weights.forestFloor[index] ?? 0);
  colour.lerp(groundPalette.soil, weights.soil[index] ?? 0);
  const rockShade = smoothStep(-0.5, 0.5, layeredNoise(seed + 907, x, z, 1.2));
  const rockColour = groundPalette.rock.clone().lerp(groundPalette.paleRock, rockShade);
  // Grass creeps into hollows of the rocky ground so it reads as natural hillside.
  const mossyHollow = smoothStep(0, 0.6, layeredNoise(seed + 953, x, z, 0.9)) * rockMossCover;
  colour.lerp(rockColour, Math.max((weights.rock[index] ?? 0) * (1 - mossyHollow), steepness(field, x, z, bareRockSlope)));
  colour.lerp(cliffStrataColour(field, seed, x, z), steepness(field, x, z, cliffSlope) * 0.6);
  colour.lerp(groundPalette.ore, (weights.ore[index] ?? 0) * 0.85);
  colour.lerp(groundPalette.coal, (weights.coal[index] ?? 0) * 0.9);
  colour.lerp(clayColour.copy(groundPalette.clay).lerp(groundPalette.wetClay, wetness), (weights.clay[index] ?? 0) * 0.9);
  colour.lerp(copperColour.copy(groundPalette.copper).lerp(groundPalette.rawCopper, (1 - greenness) * rawCopperStrength), (weights.copper[index] ?? 0) * 0.9);

  const sandEdgeWobble = layeredNoise(seed + 1009, x, z, 1.3) * 0.25;
  const sandiness = 1 - smoothStep(sandInlandReachTiles - 0.15, sandInlandReachTiles + 0.15, coastDistance + sandEdgeWobble);
  colour.lerp(groundPalette.sand, sandiness);
  colour.lerp(groundPalette.wetSand, 1 - smoothStep(0, 0.18, coastDistance));
  applyColourVariation(colour, seed, x, z);
}

function seabedColour(seed: number, x: number, z: number, distanceOutToSea: number, colour: Color): void {
  colour.copy(groundPalette.wetSand).lerp(groundPalette.seabed, smoothStep(0, 2.5, distanceOutToSea));
  applyColourVariation(colour, seed, x, z);
}

/** Brightness varies a little at two scales: broad patches and fine mottling. */
function applyColourVariation(colour: Color, seed: number, x: number, z: number): void {
  const broad = layeredNoise(seed + 1103, x, z, 6, 2) * 0.09;
  const fine = layeredNoise(seed + 1201, x, z, 0.7, 2) * 0.05;
  colour.multiplyScalar(1 + broad + fine);
}

/** How much brighter or darker the ground is for the shape around it: hollows shaded, crests lit. */
const reliefShadeStrength = 0.9;
const reliefShadeReachTiles = 0.8;
const darkestHollowShade = 0.86;
const brightestCrestShade = 1.07;

function reliefShade(field: GroundField, x: number, z: number): number {
  const reach = reliefShadeReachTiles;
  const around = [
    field.groundHeightAt(x + reach, z),
    field.groundHeightAt(x - reach, z),
    field.groundHeightAt(x, z + reach),
    field.groundHeightAt(x, z - reach),
  ];
  const averageAround = around.reduce((total, height) => total + height, 0) / around.length;
  // Positive on a crest (higher than its surroundings), negative in a hollow.
  const crestHeight = field.groundHeightAt(x, z) - averageAround;
  const shade = 1 + (crestHeight / reach) * reliefShadeStrength;
  return Math.min(Math.max(shade, darkestHollowShade), brightestCrestShade);
}

/** 0 on gentle ground, rising to 1 where the slope reaches `slope` (rise per tile). */
function steepness(field: GroundField, x: number, z: number, slope: number): number {
  const step = 1 / field.grid.samplesPerTile;
  const slopeX = (field.groundHeightAt(x + step, z) - field.groundHeightAt(x - step, z)) / (2 * step);
  const slopeZ = (field.groundHeightAt(x, z + step) - field.groundHeightAt(x, z - step)) / (2 * step);
  return smoothStep(slope * 0.7, slope * 1.3, Math.hypot(slopeX, slopeZ));
}

/** Pale and dark bands of rock, level like real strata, wavering a little along the face. */
function cliffStrataColour(field: GroundField, seed: number, x: number, z: number): Color {
  const waver = layeredNoise(seed + 1301, x, z, 1.1) * strataBandHeight * 0.6;
  const band = 0.5 + 0.5 * Math.sin(((field.groundHeightAt(x, z) + waver) / strataBandHeight) * Math.PI);
  return strataColour.copy(groundPalette.cliffShadow).lerp(groundPalette.paleRock, band);
}

const strataColour = new Color();
