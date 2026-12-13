// Where the finger has been during a drag, thinned to a few points for the
// router to steer by. The router works out the route itself; these points
// only say roughly which way the player went (round the left of a hill, say).
// Moving the finger back along its way takes the points it passes off again,
// so a drag can be "undrawn" without lifting; coming back round to the start
// keeps them, so a first loop can be drawn in one go. The tile under the finger
// changes only once the finger is well into the next tile, so a finger
// resting on a border does not make the route flicker between two answers.

import type { TileCoordinate } from '../../../simulation';

/** How far the finger must go past a tile's border before the next tile counts, in tiles. */
const borderHysteresisTiles = 0.15;
/** Steering points are kept at least this far apart, in tiles. */
const steeringSpacingTiles = 3;
/** A point this far from the straight line between start and finger, in tiles, is a detour worth steering by. */
const detourTiles = 2.5;
/** More steering points than this are thinned to every other one; the router needs only the gist. */
const mostSteeringPoints = 16;

export class FingerPath {
  private steering: TileCoordinate[] = [];
  private current: TileCoordinate;

  constructor(readonly start: TileCoordinate) {
    this.current = start;
  }

  /** The tile under the finger. */
  get finger(): TileCoordinate {
    return this.current;
  }

  /**
   * The points the finger passed between the start and where it is now, in
   * order, leaving out those close to the straight line between the two: a
   * finger drawn roughly straight leaves the router free to choose its
   * clean bend, and only a real detour (round a hill, say) steers it.
   */
  get through(): readonly TileCoordinate[] {
    return this.steering.filter((point) => tilesApart(point, this.current) > 1 && distanceFromLine(point, this.start, this.current) >= detourTiles);
  }

  /** True while the finger is on or beside the tile it went down on. */
  get isBackAtStart(): boolean {
    return tilesApart(this.current, this.start) <= 1;
  }

  /** Follows the finger to a point on the ground, in tile units. Returns true if the tile under it changed. */
  follow(x: number, z: number): boolean {
    const reach = 0.5 + borderHysteresisTiles;
    if (Math.abs(x - this.current.column) < reach && Math.abs(z - this.current.row) < reach) {
      return false;
    }
    const tile = { column: Math.round(x), row: Math.round(z) };
    if (tile.column === this.current.column && tile.row === this.current.row) {
      return false;
    }
    this.current = tile;
    this.remember(tile);
    return true;
  }

  private remember(tile: TileCoordinate): void {
    // The newest point is always beside the finger just after it is kept; only an older one the finger comes back to is passed again.
    const passedAgain = this.steering.findIndex((point, index) => index < this.steering.length - 1 && tilesApart(point, tile) <= 1);
    if (passedAgain >= 0) {
      this.steering = this.steering.slice(0, passedAgain);
    }
    const last = this.steering[this.steering.length - 1] ?? this.start;
    if (tilesApart(last, tile) >= steeringSpacingTiles) {
      this.steering.push(tile);
    }
    if (this.steering.length > mostSteeringPoints) {
      this.steering = this.steering.filter((_point, index) => index % 2 === 1);
    }
  }
}

/** How far the point lies from the straight line through two tiles, in tiles. */
function distanceFromLine(point: TileCoordinate, from: TileCoordinate, to: TileCoordinate): number {
  const alongColumn = to.column - from.column;
  const alongRow = to.row - from.row;
  const length = Math.hypot(alongColumn, alongRow);
  if (length === 0) {
    return Math.hypot(point.column - from.column, point.row - from.row);
  }
  return Math.abs(alongColumn * (point.row - from.row) - alongRow * (point.column - from.column)) / length;
}

/** Tiles apart counting a diagonal step as one. */
export function tilesApart(first: TileCoordinate, second: TileCoordinate): number {
  return Math.max(Math.abs(first.column - second.column), Math.abs(first.row - second.row));
}

export function sameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}
