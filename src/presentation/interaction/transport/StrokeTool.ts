// A tool worked by dragging a stroke across tiles: drawing track or roads,
// or marking track or roads for removal. It follows the pointer tile by
// tile, asks its rules for a plan after every new tile, shows it, and keeps
// it pending once the finger lifts, for confirm or cancel. The drawing
// rules are described in transportTools.ts.

import type { Vector2 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { TransportCommandResult } from '../../transportWorld';
import { DragTrail, sameTile } from './dragTrail';
import { EdgeScroller } from './edgeScrolling';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';
import type { TransportPreview, TransportToolKind } from './transportTools';

/** What makes one stroke tool different from another. */
export interface StrokeRules<Plan> {
  readonly tool: TransportToolKind;
  /** The fewest tiles a stroke must cover to be kept when the finger lifts. */
  readonly fewestTiles: number;
  plan(drawnTiles: readonly TileCoordinate[]): Plan;
  /** Draws the plan's ghost and markers. */
  show(plan: Plan, drawnTiles: readonly TileCoordinate[]): void;
  clear(): void;
  previewOf(plan: Plan, isPending: boolean): TransportPreview;
  canSubmit(plan: Plan): boolean;
  submit(drawnTiles: readonly TileCoordinate[]): TransportCommandResult;
  dispose(): void;
}

export class StrokeTool<Plan> implements TransportToolHandler {
  private trail: DragTrail | null = null;
  private plan: Plan | null = null;
  private isDragging = false;
  private isPending = false;
  private lastScreenPoint: Vector2 | null = null;
  private readonly edgeScroller: EdgeScroller;

  constructor(private readonly context: TransportToolContext, private readonly rules: StrokeRules<Plan>) {
    this.edgeScroller = new EdgeScroller(context);
    context.overlay.showHeightGuide(true);
  }

  tap(): void {}

  hover(): void {}

  /** One finger always draws; a stroke starting on the end of the pending one carries it on. */
  claimDrag(startScreenPoint: Vector2): boolean {
    const start = this.context.picker.groundPointAt(startScreenPoint);
    if (start === null) {
      return false;
    }
    const startTile = { column: Math.round(start.x), row: Math.round(start.z) };
    const pendingTiles = this.isPending && this.trail !== null ? this.trail.tiles : [];
    const pendingEnd = pendingTiles[pendingTiles.length - 1];
    this.trail = new DragTrail(pendingEnd !== undefined && sameTile(pendingEnd, startTile) ? pendingTiles : []);
    this.trail.extendTo(start.x, start.z);
    this.isDragging = true;
    this.isPending = false;
    this.lastScreenPoint = startScreenPoint.clone();
    this.replan();
    return true;
  }

  dragMove(screenPoint: Vector2): void {
    this.lastScreenPoint = screenPoint.clone();
    this.followPointer();
  }

  /** A second finger landing (cancelled) still keeps a stroke long enough to be worth keeping. */
  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    if (!cancelled) {
      this.lastScreenPoint = screenPoint.clone();
      this.followPointer();
    }
    this.isDragging = false;
    this.lastScreenPoint = null;
    this.edgeScroller.stop();
    if (this.trail === null || this.trail.tiles.length < this.rules.fewestTiles) {
      this.cancel();
      return;
    }
    this.isPending = true;
    this.announce();
  }

  advance(deltaSeconds: number): void {
    if (this.isDragging && this.lastScreenPoint !== null && this.edgeScroller.advance(this.lastScreenPoint, deltaSeconds)) {
      this.followPointer();
    }
  }

  /** A route handed over ready-drawn (the goal card's suggestion): shown pending, exactly as if just drawn. */
  showPending(drawnTiles: readonly TileCoordinate[]): void {
    this.trail = new DragTrail(drawnTiles);
    this.isDragging = false;
    this.isPending = true;
    this.replan();
  }

  confirm(): TransportCommandResult | null {
    if (!this.isPending || this.trail === null || this.plan === null) {
      return null;
    }
    const result = this.rules.canSubmit(this.plan) ? this.rules.submit(this.trail.tiles) : { done: false as const, reason: 'notBuildable' };
    this.context.announceOutcome({ tool: this.rules.tool, result });
    if (result.done) {
      this.cancel();
    }
    return result;
  }

  cancel(): void {
    this.trail = null;
    this.plan = null;
    this.isPending = false;
    this.rules.clear();
    this.context.announcePreview(null);
  }

  dispose(): void {
    this.rules.clear();
    this.rules.dispose();
    this.context.overlay.showHeightGuide(false);
    this.context.announcePreview(null);
  }

  private followPointer(): void {
    const point = this.lastScreenPoint === null ? null : this.context.picker.groundPointAt(this.lastScreenPoint);
    if (point !== null && this.trail !== null && this.trail.extendTo(point.x, point.z)) {
      this.replan();
    }
  }

  private replan(): void {
    if (this.trail === null) {
      return;
    }
    this.plan = this.rules.plan(this.trail.tiles);
    this.rules.show(this.plan, this.trail.tiles);
    this.announce();
  }

  private announce(): void {
    this.context.announcePreview(this.plan === null ? null : this.rules.previewOf(this.plan, this.isPending));
  }
}
