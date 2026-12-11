// Rows of grain on ridged soil, for the farm's field and the crop fields
// around farms. A field is a continuous low stand of crop with the rows
// raised as soft, ruffled ridges along its top and a narrow margin of dark
// earth around its edge, with a few ears of grain standing proud along each
// crest. From far away it reads as a golden or green carpet with fine
// stripes, as a tended field does; close up, as growing grain.

import { ConeGeometry, PlaneGeometry } from 'three';
import type { BufferGeometry, Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { createSeededRandom, type SeededRandom } from '../assembly/seededRandom';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { hashToSignedUnit } from './lumpyBall';

export interface CropRowsOptions {
  /** Centre of the field on the ground. */
  readonly at: Vec3;
  /** Length of each row, along x. */
  readonly rowLength: number;
  /** Total depth of the field across the rows, along z. */
  readonly depth: number;
  readonly rowCount: number;
  /** 0 is young green growth, 1 is golden grain ready for the harvest. */
  readonly ripeness: number;
  readonly seed: number;
}

/** The stand of crop between the rows, and the rows' crests above it. */
const standHeight = 0.03;
const cropHeight = 0.06;
/** Share of each row's width its ridge covers; between ridges the lower stand shows. */
const cropShareOfRow = 0.82;
/** The margin of bare earth round the field's edge. */
const earthMarginTiles = 0.018;
/** Spacing of the standing ears along a row's crest. */
const earSpacing = 0.15;
/** Length of one ruffled step along a row's crest; finer adds triangles the eye cannot see at play distance. */
const crestStepTiles = 0.12;

const youngCrop = mixOf(palette.foliageLight, palette.grass, 0.4);
/** Ripe grain: the guide's wheat, softened towards hay so a field glows rather than glares. */
const ripeCrop = mixOf(palette.wheat, palette.hay, 0.5).multiplyScalar(0.92);
const furrowSoil = mixOf(palette.soil, palette.timberDark, 0.6);

export function addCropRows(assembly: ModelAssembly, field: CropRowsOptions): void {
  const random = createSeededRandom(field.seed);
  const [centreX, y, centreZ] = field.at;
  const rowSpacing = field.depth / field.rowCount;
  const cropColour = mixOf(youngCrop, ripeCrop, field.ripeness);
  // The bare earth under the whole field, then the low stand of crop filling it.
  assembly.add(placed(createBevelledBoxGeometry({ width: field.rowLength, height: 0.012, depth: field.depth }, 0.006), { at: [centreX, y - 0.006, centreZ] }), furrowSoil);
  const standSize = { width: field.rowLength - earthMarginTiles * 2, height: standHeight, depth: field.depth - earthMarginTiles * 2 };
  assembly.add(placed(createBevelledBoxGeometry(standSize, 0.008), { at: [centreX, y, centreZ] }), mixOf(cropColour, furrowSoil, 0.3));
  for (let row = 0; row < field.rowCount; row += 1) {
    const rowZ = centreZ - field.depth / 2 + rowSpacing * (row + 0.5);
    // Neighbouring rows differ a shade, as a field does where the light catches it.
    const rowColour = mixOf(cropColour, random.next() < 0.5 ? palette.hay : palette.soil, random.between(0, 0.18));
    const rowLength = field.rowLength - earthMarginTiles * 2;
    const band = createCropBand(rowLength, rowSpacing * cropShareOfRow, field.seed * 31 + row);
    assembly.add(placed(band, { at: [centreX, y, rowZ] }), rowColour);
    addEars(assembly, random, [centreX, y, rowZ], rowLength, mixOf(rowColour, palette.brassLight, 0.35));
  }
}

/**
 * A long, low band of crop: only its top surface, divided along its length,
 * raised to a rounded crest in the middle and ruffled, and lowered to the stand
 * at its sides and ends so it needs no walls. It catches the light like the top
 * of a stand of grain and sways along its length.
 */
function createCropBand(length: number, width: number, seed: number): BufferGeometry {
  const lengthSegments = Math.max(3, Math.round(length / crestStepTiles));
  const band = new PlaneGeometry(length, width, lengthSegments, 2);
  band.rotateX(-Math.PI / 2);
  const positions = band.getAttribute('position');
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const x = positions.getX(vertex);
    const z = positions.getZ(vertex);
    const towardsSide = Math.abs(z) / (width / 2);
    const towardsEnd = Math.abs(x) / (length / 2);
    const ruffle = hashToSignedUnit(x, 0, z, seed) * 0.1;
    // A rounded crest, falling away on every side to the stand between the rows.
    const raise = (1 - towardsSide ** 2) * (1 - towardsEnd ** 8);
    positions.setY(vertex, standHeight + (cropHeight - standHeight) * raise * (1 + ruffle));
  }
  return band;
}

/** A few ears of grain standing above the crest, leaning this way and that. */
function addEars(assembly: ModelAssembly, random: SeededRandom, rowCentre: Vec3, rowLength: number, colour: Color): void {
  const earCount = Math.max(2, Math.floor(rowLength / earSpacing));
  for (let ear = 0; ear < earCount; ear += 1) {
    const x = rowCentre[0] - rowLength / 2 + (rowLength * (ear + 0.5)) / earCount + random.around(0.012);
    const height = random.between(0.025, 0.035);
    const spike = new ConeGeometry(0.006, height, 4, 1, true);
    spike.translate(0, height / 2, 0);
    spike.rotateX(random.around(0.35));
    spike.rotateZ(random.around(0.35));
    assembly.add(placed(spike, { at: [x, rowCentre[1] + cropHeight * 0.75, rowCentre[2] + random.around(0.008)] }), colour);
  }
}
