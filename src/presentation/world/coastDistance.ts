// How far each ground sample lies from the coast, in tiles: positive inland,
// negative out at sea. The ground's height is shaped from this, so beaches
// rise gently from the water and the sea floor shelves away from the shore.

import type { TileMap } from '../../simulation';
import { tileAt } from '../../simulation';
import { forEachSample, gaussianBlur, type GroundSampleGrid } from './groundSampleGrid';
import { layeredNoise } from './seededNoise';

/** How far the drawn coastline may wander from the tile edges, in tiles. */
const coastlineWobbleTiles = 0.16;
const coastlineWobbleFeatureSizeTiles = 2.5;
/** Rounds the square corners the tile grid would otherwise leave in the coast. */
const coastlineRoundingTiles = 0.32;

export function computeSignedCoastDistance(map: TileMap, grid: GroundSampleGrid, seed: number): Float32Array {
  const isLand = landMask(map, grid);
  const distanceToSea = chamferDistance(grid, isLand, true);
  const distanceToLand = chamferDistance(grid, isLand, false);
  const halfSampleTiles = 0.5 / grid.samplesPerTile;
  const signedDistance = new Float32Array(isLand.length);
  forEachSample(grid, (index, x, z) => {
    // The true coast lies halfway between a land sample and its sea neighbour.
    const straightDistance = isLand[index] === 1
      ? (distanceToSea[index] ?? 0) / grid.samplesPerTile - halfSampleTiles
      : halfSampleTiles - (distanceToLand[index] ?? 0) / grid.samplesPerTile;
    const wobble = layeredNoise(seed + 101, x, z, coastlineWobbleFeatureSizeTiles) * coastlineWobbleTiles;
    signedDistance[index] = straightDistance + wobble;
  });
  return gaussianBlur(grid, signedDistance, coastlineRoundingTiles);
}

/** 1 where the tile under the sample is land, 0 for ocean and for anything off the map. */
function landMask(map: TileMap, grid: GroundSampleGrid): Uint8Array {
  const isLand = new Uint8Array(grid.columnCount * grid.rowCount);
  forEachSample(grid, (index, x, z) => {
    const tile = tileAt(map, { column: Math.round(x), row: Math.round(z) });
    isLand[index] = tile !== null && tile.terrain !== 'ocean' ? 1 : 0;
  });
  return isLand;
}

/**
 * Distance in samples from each sample of one kind (land when `fromLand`)
 * to the nearest sample of the other kind, by the classic two-pass chamfer
 * method: close to true distance and fast enough to run when a game loads.
 */
function chamferDistance(grid: GroundSampleGrid, isLand: Uint8Array, fromLand: boolean): Float32Array {
  const far = grid.columnCount + grid.rowCount;
  const distance = new Float32Array(isLand.length);
  for (let index = 0; index < isLand.length; index += 1) {
    distance[index] = (isLand[index] === 1) === fromLand ? far : 0;
  }
  const diagonal = Math.SQRT2;
  const forwardNeighbours: readonly [number, number, number][] = [[-1, 0, 1], [0, -1, 1], [-1, -1, diagonal], [1, -1, diagonal]];
  const backwardNeighbours: readonly [number, number, number][] = [[1, 0, 1], [0, 1, 1], [1, 1, diagonal], [-1, 1, diagonal]];
  const relax = (column: number, row: number, neighbours: readonly [number, number, number][]) => {
    const index = row * grid.columnCount + column;
    let best = distance[index] ?? far;
    for (const [offsetColumn, offsetRow, stepLength] of neighbours) {
      const neighbourColumn = column + offsetColumn;
      const neighbourRow = row + offsetRow;
      if (neighbourColumn < 0 || neighbourRow < 0 || neighbourColumn >= grid.columnCount || neighbourRow >= grid.rowCount) {
        continue;
      }
      best = Math.min(best, (distance[neighbourRow * grid.columnCount + neighbourColumn] ?? far) + stepLength);
    }
    distance[index] = best;
  };
  for (let row = 0; row < grid.rowCount; row += 1) {
    for (let column = 0; column < grid.columnCount; column += 1) {
      relax(column, row, forwardNeighbours);
    }
  }
  for (let row = grid.rowCount - 1; row >= 0; row -= 1) {
    for (let column = grid.columnCount - 1; column >= 0; column -= 1) {
      relax(column, row, backwardNeighbours);
    }
  }
  return distance;
}
