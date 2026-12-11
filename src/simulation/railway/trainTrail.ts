// A train's place on the track (see TrainTrail): the tiles under it, front
// first, and how far its front has come along the first step. Distances here
// are measured backwards from the front along the trail: the centre of
// trail tile k lies `frontProgressTiles + k − 1` tiles behind the front.
//
// A train touches a tile when any part of it lies within half a tile of that
// tile's centre. No two trains ever touch the same tile; that is the safety
// rule everything else keeps.

import type { TileCoordinate } from '../world/worldState';
import type { TrainTrail } from './railwayState';
import { copyTile } from './tileSteps';

/** Rounding allowance, so a train standing exactly on a tile edge does not count as touching the tile beyond. */
export const positionTolerance = 1e-6;

/** How far behind the front the centre of trail tile `index` lies. Negative for the tile the front is heading into. */
export function tilesBehindFront(trail: TrainTrail, index: number): number {
  return trail.frontProgressTiles + index - 1;
}

/** The trail tiles any part of a train `lengthTiles` long touches, front first. */
export function touchedTiles(trail: TrainTrail, lengthTiles: number): TileCoordinate[] {
  return trail.tiles.filter((_tile, index) => {
    const centre = tilesBehindFront(trail, index);
    return centre + 0.5 > positionTolerance && centre - 0.5 < lengthTiles - positionTolerance;
  });
}

/** The tile the front of the train is in. */
export function frontTile(trail: TrainTrail): TileCoordinate {
  const tile = trail.frontProgressTiles > 0.5 ? trail.tiles[0] : trail.tiles[1];
  return tile ?? trail.tiles[0] ?? { column: 0, row: 0 };
}

/** Drops trail tiles beyond the one past the rear, keeping at least two. */
export function trimTrail(trail: TrainTrail, lengthTiles: number): void {
  let keep = 2;
  while (keep < trail.tiles.length && tilesBehindFront(trail, keep - 1) < lengthTiles) {
    keep += 1;
  }
  trail.tiles.length = Math.min(trail.tiles.length, keep);
}

/**
 * The same train facing the other way: its rear becomes its front. Occupies
 * exactly the same stretch of track, so turning round can never touch
 * another train.
 */
export function reversedTrail(trail: TrainTrail, lengthTiles: number): TrainTrail {
  const rearIndex = trail.tiles.findIndex((_tile, index) => tilesBehindFront(trail, index) >= lengthTiles - positionTolerance);
  const beyondRear = rearIndex === -1 ? trail.tiles.length - 1 : rearIndex;
  const rearSideTile = Math.max(beyondRear - 1, 0);
  const progressFromRearSide = lengthTiles - tilesBehindFront(trail, rearSideTile);
  const reversedTiles = trail.tiles.slice(0, beyondRear + 1).reverse().map(copyTile);
  if (progressFromRearSide <= positionTolerance && reversedTiles.length > 2) {
    return { tiles: reversedTiles.slice(1), frontProgressTiles: 1 };
  }
  return { tiles: reversedTiles, frontProgressTiles: Math.min(1, Math.max(progressFromRearSide, positionTolerance)) };
}
