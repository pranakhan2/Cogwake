// The tool for taking up track or road by dragging along it. The finger
// goes down on the line (or beside it) and the stretch from there to the
// tile under the finger lights up red, with its refund. Lifting takes it up
// at once; a stretch longer than a few tiles waits for "Take it up" instead,
// since putting it back would cost the full price. A drag that does not
// start on the line is left to the map, which pans.

import type { Vector2 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { TransportCommandResult } from '../../transportWorld';
import { EdgeScroller } from './edgeScrolling';
import type { EraseRules } from './eraseRules';
import { FingerPath } from './fingerPath';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';

/** Stretches longer than this ask before they come up. */
export const longestStretchTakenUpAtOnce = 6;

export class EraseDragTool<Plan> implements TransportToolHandler {
  private path: FingerPath | null = null;
  private plan: Plan | null = null;
  private isWaiting = false;
  private needsStretch = false;
  private lastScreenPoint: Vector2 | null = null;
  private readonly edgeScroller: EdgeScroller;

  constructor(private readonly context: TransportToolContext, private readonly rules: EraseRules<Plan>) {
    this.edgeScroller = new EdgeScroller(context);
  }

  claimDrag(startScreenPoint: Vector2): boolean {
    const point = this.context.picker.groundPointAt(startScreenPoint);
    const start = point === null ? null : this.lineTileNear({ column: Math.round(point.x), row: Math.round(point.z) });
    if (start === null) {
      return false;
    }
    this.path = new FingerPath(start);
    this.isWaiting = false;
    this.lastScreenPoint = startScreenPoint.clone();
    this.showStretch();
    return true;
  }

  dragMove(screenPoint: Vector2): void {
    this.lastScreenPoint = screenPoint.clone();
    this.followFinger();
  }

  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    this.edgeScroller.stop();
    if (cancelled || this.path === null) {
      this.cancel();
      return;
    }
    this.lastScreenPoint = screenPoint.clone();
    this.followFinger();
    this.showStretch();
    if (this.plan === null || !this.rules.canRemove(this.plan)) {
      this.cancel();
    } else if (this.rules.tilesOf(this.plan).length > longestStretchTakenUpAtOnce) {
      this.isWaiting = true;
      this.announce();
    } else {
      this.takeUp();
    }
  }

  /** A tap away from a stretch that waits drops it. */
  tap(): void {
    if (this.isWaiting) {
      this.cancel();
    }
  }

  hover(): void {}

  advance(deltaSeconds: number): void {
    if (this.path !== null && !this.isWaiting && this.lastScreenPoint !== null && this.edgeScroller.advance(this.lastScreenPoint, deltaSeconds)) {
      this.followFinger();
    }
    if (this.needsStretch) {
      this.showStretch();
    }
  }

  showSuggested(drawnTiles: readonly TileCoordinate[]): void {
    this.path = null;
    this.plan = this.rules.planDrawn(drawnTiles);
    this.isWaiting = true;
    this.rules.show(this.plan);
    this.announce();
  }

  build(): TransportCommandResult | null {
    return this.isWaiting && this.plan !== null && this.rules.canRemove(this.plan) ? this.takeUp() : null;
  }

  cancel(): void {
    this.path = null;
    this.plan = null;
    this.isWaiting = false;
    this.needsStretch = false;
    this.lastScreenPoint = null;
    this.rules.clear();
    this.context.announcePreview(null);
  }

  dispose(): void {
    this.cancel();
    this.rules.dispose();
  }

  private followFinger(): void {
    const point = this.lastScreenPoint === null ? null : this.context.picker.groundPointAt(this.lastScreenPoint);
    if (point !== null && this.path !== null && this.path.follow(point.x, point.z)) {
      this.needsStretch = true;
    }
  }

  private showStretch(): void {
    this.needsStretch = false;
    if (this.path === null) {
      return;
    }
    this.plan = this.rules.stretchBetween(this.path.start, this.path.finger);
    this.rules.show(this.plan);
    this.announce();
  }

  private takeUp(): TransportCommandResult | null {
    if (this.plan === null) {
      return null;
    }
    const result = this.rules.remove(this.plan);
    this.context.announceOutcome({ tool: this.rules.tool, result });
    this.cancel();
    return result;
  }

  /** The tile itself if it is on the line, else a neighbour that is, so a finger landing just off the rails still counts. */
  private lineTileNear(tile: TileCoordinate): TileCoordinate | null {
    if (this.rules.isOnTheLine(tile)) {
      return tile;
    }
    const neighbours = [-1, 0, 1].flatMap((columnStep) => [-1, 0, 1].map((rowStep) => ({ column: tile.column + columnStep, row: tile.row + rowStep })));
    return neighbours.find((neighbour) => this.rules.isOnTheLine(neighbour)) ?? null;
  }

  private announce(): void {
    this.context.announcePreview(this.plan === null ? null : this.rules.previewOf(this.plan, this.path?.finger ?? null, this.isWaiting));
  }
}
