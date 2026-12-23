// Grading the ground where things are built on it. Railway builders level a
// formation for the track, roads are graded smooth, and a building stands on
// a flat pad: so the natural rolling ground is pressed to exactly the height
// the track, road or building needs, with a soft shoulder back to the land
// around. Where the land was higher this cuts a shallow cutting, where it was
// lower it raises a low embankment. Nothing is graded over water.
//
// A stroke is a line of points (a track or road centreline) with the height
// wanted at each; a pad is a square (a building plot). Each ground sample
// takes the height of whichever stroke or pad holds it most firmly, and
// where several points of a line hold it fully, that of the nearest: on a
// slope any other would leave the ground above the rails or below them.

import { forEachSample, sampleCount, type GroundSampleGrid } from './groundSampleGrid';
import { smoothStep } from './seededNoise';

export interface FormationPoint {
  readonly x: number;
  readonly z: number;
  /** The ground height wanted under this point. */
  readonly height: number;
}

export interface FormationStroke {
  /** Close enough together (a tenth of a tile or so) that the stroke is continuous. */
  readonly points: readonly FormationPoint[];
  /** Ground within this distance of the line is graded fully. */
  readonly coreHalfWidthTiles: number;
  /** Beyond the core the grading fades out over this distance. */
  readonly shoulderWidthTiles: number;
}

export interface FormationPad {
  readonly centreX: number;
  readonly centreZ: number;
  readonly halfSizeTiles: number;
  readonly shoulderWidthTiles: number;
  readonly height: number;
}

export interface GroundFormations {
  readonly strokes: readonly FormationStroke[];
  readonly pads: readonly FormationPad[];
}

export const noFormations: GroundFormations = { strokes: [], pads: [] };

/** How firmly each sample is graded (0 to 1) and to what height. */
export interface GradedGround {
  readonly hold: Float32Array;
  readonly height: Float32Array;
}

export function gradeGround(
  grid: GroundSampleGrid,
  formations: GroundFormations,
  isOverWater: (x: number, z: number) => boolean,
): GradedGround {
  const hold = new Float32Array(sampleCount(grid));
  const height = new Float32Array(sampleCount(grid));
  const distance = new Float32Array(sampleCount(grid)).fill(Number.POSITIVE_INFINITY);
  const offer: Offer = (index, firmness, wantedHeight, distanceTiles) => {
    const held = hold[index] ?? 0;
    if (firmness > held || (firmness > 0 && firmness === held && distanceTiles < (distance[index] ?? 0))) {
      hold[index] = firmness;
      distance[index] = distanceTiles;
      height[index] = wantedHeight;
    }
  };
  for (const stroke of formations.strokes) {
    stampStroke(grid, stroke, offer);
  }
  for (const pad of formations.pads) {
    stampPad(grid, pad, offer);
  }
  forEachSample(grid, (index, x, z) => {
    if ((hold[index] ?? 0) > 0 && isOverWater(x, z)) {
      hold[index] = 0;
    }
  });
  return { hold, height };
}

type Offer = (index: number, firmness: number, wantedHeight: number, distanceTiles: number) => void;

function stampStroke(grid: GroundSampleGrid, stroke: FormationStroke, offer: Offer): void {
  const reach = stroke.coreHalfWidthTiles + stroke.shoulderWidthTiles;
  for (const point of stroke.points) {
    forSamplesNear(grid, point.x, point.z, reach, (index, sampleX, sampleZ) => {
      const distance = Math.hypot(sampleX - point.x, sampleZ - point.z);
      offer(index, firmnessAt(distance, stroke.coreHalfWidthTiles, stroke.shoulderWidthTiles), point.height, distance);
    });
  }
}

function stampPad(grid: GroundSampleGrid, pad: FormationPad, offer: Offer): void {
  const reach = pad.halfSizeTiles + pad.shoulderWidthTiles;
  forSamplesNear(grid, pad.centreX, pad.centreZ, reach, (index, sampleX, sampleZ) => {
    const distance = Math.max(Math.abs(sampleX - pad.centreX), Math.abs(sampleZ - pad.centreZ));
    offer(index, firmnessAt(distance, pad.halfSizeTiles, pad.shoulderWidthTiles), pad.height, distance);
  });
}

/** Full inside the core, easing to nothing across the shoulder. */
function firmnessAt(distance: number, coreHalfWidth: number, shoulderWidth: number): number {
  return 1 - smoothStep(coreHalfWidth, coreHalfWidth + shoulderWidth, distance);
}

function forSamplesNear(
  grid: GroundSampleGrid,
  x: number,
  z: number,
  reachTiles: number,
  visit: (index: number, sampleX: number, sampleZ: number) => void,
): void {
  const toColumn = (worldX: number) => (worldX - grid.firstSampleX) * grid.samplesPerTile;
  const toRow = (worldZ: number) => (worldZ - grid.firstSampleZ) * grid.samplesPerTile;
  const firstColumn = Math.max(0, Math.ceil(toColumn(x - reachTiles)));
  const lastColumn = Math.min(grid.columnCount - 1, Math.floor(toColumn(x + reachTiles)));
  const firstRow = Math.max(0, Math.ceil(toRow(z - reachTiles)));
  const lastRow = Math.min(grid.rowCount - 1, Math.floor(toRow(z + reachTiles)));
  for (let row = firstRow; row <= lastRow; row += 1) {
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      visit(row * grid.columnCount + column, grid.firstSampleX + column / grid.samplesPerTile, grid.firstSampleZ + row / grid.samplesPerTile);
    }
  }
}
