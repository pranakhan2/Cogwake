// A train's place on the track (see TrainTrail): the tiles under it, front
// first, and how far its front has come along the first step. Distances here
// are measured backwards from the front along the trail: the centre of
// trail tile k lies `frontProgressTiles + k − 1` tiles behind the front.
//
// A train touches a tile when any part of it lies within half a tile of that
// tile's centre. No two trains ever touch the same tile; that is the safety
// rule everything else keeps.

import type { TileCoordinate } from '../world/worldState';

/**
 * Where a train is. `tiles` runs from the tile the front is heading into back
 * past the rear; the front lies `frontProgressTiles` (more than 0, at most 1)
 * of the way from the centre of `tiles[1]` to the centre of `tiles[0]`. The
 * cars follow the track back from the front through the listed tiles.
 */
export interface TrainTrail {
  tiles: TileCoordinate[];
  frontProgressTiles: number;
}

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

/** Drops trail tiles beyond the one past the rear, keeping at least two. */
export function trimTrail(trail: TrainTrail, lengthTiles: number): void {
  let keep = 2;
  while (keep < trail.tiles.length && tilesBehindFront(trail, keep - 1) < lengthTiles) {
    keep += 1;
  }
  trail.tiles.length = Math.min(trail.tiles.length, keep);
}
