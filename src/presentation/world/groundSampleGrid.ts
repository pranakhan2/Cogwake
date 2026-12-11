// A regular grid of sample points laid over the map (and a margin of sea
// around it) on which the ground's height, coast distance and terrain blend
// are worked out once. Between samples, values are blended bilinearly, so the
// ground is smooth everywhere and tiles never show.

import type { MapDimensions } from '../../simulation';

export interface GroundSampleGrid {
  /** World x of the first sample column; tile (0, 0) is centred on x = 0, z = 0. */
  readonly firstSampleX: number;
  readonly firstSampleZ: number;
  readonly samplesPerTile: number;
  readonly columnCount: number;
  readonly rowCount: number;
}

/**
 * Samples start a margin of tiles outside the map so the coast of an island
 * near the edge still slopes into the sea. Three samples per tile keeps the
 * terrain mesh light enough for phones while letting the coastline curve
 * within a tile.
 */
export function createGroundSampleGrid(map: MapDimensions, marginTiles: number, samplesPerTile: number): GroundSampleGrid {
  const spanX = map.widthTiles - 1 + marginTiles * 2;
  const spanZ = map.heightTiles - 1 + marginTiles * 2;
  return {
    firstSampleX: -marginTiles,
    firstSampleZ: -marginTiles,
    samplesPerTile,
    columnCount: Math.round(spanX * samplesPerTile) + 1,
    rowCount: Math.round(spanZ * samplesPerTile) + 1,
  };
}

export function sampleCount(grid: GroundSampleGrid): number {
  return grid.columnCount * grid.rowCount;
}

export function sampleX(grid: GroundSampleGrid, sampleColumn: number): number {
  return grid.firstSampleX + sampleColumn / grid.samplesPerTile;
}

export function sampleZ(grid: GroundSampleGrid, sampleRow: number): number {
  return grid.firstSampleZ + sampleRow / grid.samplesPerTile;
}

/** Calls `visit` for every sample with its index and world position, row by row. */
export function forEachSample(grid: GroundSampleGrid, visit: (index: number, x: number, z: number) => void): void {
  for (let sampleRow = 0; sampleRow < grid.rowCount; sampleRow += 1) {
    const z = sampleZ(grid, sampleRow);
    for (let sampleColumn = 0; sampleColumn < grid.columnCount; sampleColumn += 1) {
      visit(sampleRow * grid.columnCount + sampleColumn, sampleX(grid, sampleColumn), z);
    }
  }
}

/** The grid's value at any world point, blended from the four samples around it. */
export function sampleBilinear(
  grid: GroundSampleGrid,
  values: Float32Array,
  x: number,
  z: number,
  valueOutsideGrid: number,
): number {
  const gridX = (x - grid.firstSampleX) * grid.samplesPerTile;
  const gridZ = (z - grid.firstSampleZ) * grid.samplesPerTile;
  if (gridX < 0 || gridZ < 0 || gridX > grid.columnCount - 1 || gridZ > grid.rowCount - 1) {
    return valueOutsideGrid;
  }
  const column = Math.min(Math.floor(gridX), grid.columnCount - 2);
  const row = Math.min(Math.floor(gridZ), grid.rowCount - 2);
  const blendX = gridX - column;
  const blendZ = gridZ - row;
  const index = row * grid.columnCount + column;
  const northWest = values[index] ?? valueOutsideGrid;
  const northEast = values[index + 1] ?? valueOutsideGrid;
  const southWest = values[index + grid.columnCount] ?? valueOutsideGrid;
  const southEast = values[index + grid.columnCount + 1] ?? valueOutsideGrid;
  const north = northWest + (northEast - northWest) * blendX;
  const south = southWest + (southEast - southWest) * blendX;
  return north + (south - north) * blendZ;
}

/**
 * Softens a field with a Gaussian blur of the given width in tiles, done as a
 * horizontal pass then a vertical one. Edges repeat their outermost sample.
 */
export function gaussianBlur(grid: GroundSampleGrid, values: Float32Array, blurWidthTiles: number): Float32Array {
  const sigmaSamples = blurWidthTiles * grid.samplesPerTile;
  const radius = Math.ceil(sigmaSamples * 2.5);
  const weights = gaussianWeights(sigmaSamples, radius);
  const horizontal = blurPass(grid, values, weights, radius, 1, grid.columnCount);
  return blurPass(grid, horizontal, weights, radius, grid.columnCount, grid.rowCount);
}

function gaussianWeights(sigma: number, radius: number): Float32Array {
  const weights = new Float32Array(radius * 2 + 1);
  let total = 0;
  for (let offset = -radius; offset <= radius; offset += 1) {
    const weight = Math.exp(-(offset * offset) / (2 * sigma * sigma));
    weights[offset + radius] = weight;
    total += weight;
  }
  return weights.map((weight) => weight / total);
}

/** One direction of the blur: `step` is 1 along rows or the row length along columns. */
function blurPass(
  grid: GroundSampleGrid,
  values: Float32Array,
  weights: Float32Array,
  radius: number,
  step: number,
  lineLength: number,
): Float32Array {
  const blurred = new Float32Array(values.length);
  for (let index = 0; index < values.length; index += 1) {
    const positionInLine = step === 1 ? index % grid.columnCount : Math.floor(index / grid.columnCount);
    let total = 0;
    for (let offset = -radius; offset <= radius; offset += 1) {
      const clampedOffset = Math.min(Math.max(positionInLine + offset, 0), lineLength - 1) - positionInLine;
      total += (values[index + clampedOffset * step] ?? 0) * (weights[offset + radius] ?? 0);
    }
    blurred[index] = total;
  }
  return blurred;
}
