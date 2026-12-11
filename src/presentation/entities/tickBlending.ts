// Smooth motion between simulation ticks. The simulation moves things ten
// times a second; the screen draws far more often, so every moving thing is
// drawn part-way between where it was a tick ago and where it is now.

import type { WorldPosition } from '../../simulation';

export function blendPositions(previous: WorldPosition, current: WorldPosition, tickProgress: number): WorldPosition {
  return {
    column: previous.column + (current.column - previous.column) * tickProgress,
    row: previous.row + (current.row - previous.row) * tickProgress,
  };
}

/** Steps longer than this in one tick are rebuilt lines or routes, not travel; they are not blended. */
const longestBlendedStepTiles = 2;

/**
 * Trains and ships record how far along their route they are, but not how
 * far they were a tick ago, so the presentation remembers it: whenever the
 * tick count moves on, the distance seen before becomes the previous one.
 */
export class DistanceBlender {
  private previousDistance: number | null = null;
  private latestDistance = 0;
  private latestTick = -1;

  blend(currentDistance: number, tick: number, tickProgress: number): number {
    if (this.previousDistance === null) {
      this.previousDistance = currentDistance;
      this.latestDistance = currentDistance;
      this.latestTick = tick;
    } else if (tick !== this.latestTick) {
      this.previousDistance = this.latestDistance;
      this.latestDistance = currentDistance;
      this.latestTick = tick;
    } else {
      // A command (such as extending a line at its first stop) may move the distance between ticks.
      this.latestDistance = currentDistance;
    }
    if (Math.abs(this.latestDistance - this.previousDistance) > longestBlendedStepTiles) {
      this.previousDistance = this.latestDistance;
    }
    return this.previousDistance + (this.latestDistance - this.previousDistance) * tickProgress;
  }
}
