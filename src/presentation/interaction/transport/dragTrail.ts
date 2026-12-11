// The tiles a finger or mouse drags across, as a chain of edge neighbours
// ready for planTrack or planRoad. The pointer must move well into the next
// tile before it counts (so a finger wobbling on a tile border does not
// zigzag the route), gaps left by a fast drag are filled with a staircase
// of edge steps, and dragging back over the last tile takes it off again.

import type { TileCoordinate } from '../../../simulation';

/** How far past a tile's border the pointer must go before the next tile counts, in tiles. */
const borderHysteresisTiles = 0.18;
/** Longer than any stretch the rules would build; beyond it the trail stops growing, so planning stays quick. */
const longestTrailTiles = 64;

export class DragTrail {
  private readonly trail: TileCoordinate[] = [];

  constructor(startingTiles: readonly TileCoordinate[] = []) {
    this.trail.push(...startingTiles);
  }

  get tiles(): readonly TileCoordinate[] {
    return this.trail;
  }

  /** Follows the pointer to a point on the ground, in tile units. Returns true if the trail changed. */
  extendTo(x: number, z: number): boolean {
    const last = this.trail[this.trail.length - 1];
    const tile = { column: Math.round(x), row: Math.round(z) };
    if (last === undefined) {
      this.trail.push(tile);
      return true;
    }
    if (sameTile(tile, last) || isWithinHysteresis(last, x, z)) {
      return false;
    }
    for (const step of edgeStepsBetween(last, tile)) {
      this.stepOnto(step);
      if (this.trail.length >= longestTrailTiles) {
        break;
      }
    }
    return true;
  }

  private stepOnto(tile: TileCoordinate): void {
    const beforeLast = this.trail[this.trail.length - 2];
    if (beforeLast !== undefined && sameTile(beforeLast, tile)) {
      this.trail.pop();
      return;
    }
    this.trail.push(tile);
  }
}

/** True while the pointer is still close enough to the tile it is leaving. */
function isWithinHysteresis(tile: TileCoordinate, x: number, z: number): boolean {
  const reach = 0.5 + borderHysteresisTiles;
  return Math.abs(x - tile.column) < reach && Math.abs(z - tile.row) < reach;
}

/** Edge steps from one tile to another, alternating between the axes so a diagonal drag becomes a fine staircase. */
export function edgeStepsBetween(from: TileCoordinate, to: TileCoordinate): TileCoordinate[] {
  const steps: TileCoordinate[] = [];
  let column = from.column;
  let row = from.row;
  while (column !== to.column || row !== to.row) {
    const columnsLeft = Math.abs(to.column - column);
    const rowsLeft = Math.abs(to.row - row);
    if (columnsLeft >= rowsLeft) {
      column += Math.sign(to.column - column);
    } else {
      row += Math.sign(to.row - row);
    }
    steps.push({ column, row });
  }
  return steps;
}

export function sameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}
