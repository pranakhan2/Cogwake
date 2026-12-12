// The tool for drawing track or a road as a rubber band. The finger going
// down sets the start; as it moves, the router works out the route from the
// start to the tile under the finger, steered by where the finger has been,
// at most once a frame and only when that tile changes. The route is shown
// as the ghost, and lifting the finger starts the works for exactly that.
// Tapping a start and then an end plans the same way and waits for "Build
// it". The drawing rules are described in transportTools.ts.

import type { Vector2 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { TransportCommandResult } from '../../transportWorld';
import { EdgeScroller } from './edgeScrolling';
import { FingerPath, tilesApart } from './fingerPath';
import type { OfferedRoute, RouteRules } from './routeRules';
import { SnapRings, type SnapRing } from './SnapRings';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';
import type { RouteStage } from './transportTools';

/** How often the ringed starting points are looked up again, as works finish and lines grow. */
const startingPointsRefreshSeconds = 1;

export class RouteDragTool<Plan> implements TransportToolHandler {
  private stage: RouteStage | null = null;
  private start: TileCoordinate | null = null;
  private finger: TileCoordinate | null = null;
  private path: FingerPath | null = null;
  private route: OfferedRoute<Plan> | null = null;
  private needsRoute = false;
  private lastScreenPoint: Vector2 | null = null;
  /** Where the last stretch built ends, ringed so the next drag carries on from it. */
  private builtEnd: TileCoordinate | null = null;
  private secondsSinceStartingPoints = 0;
  private readonly edgeScroller: EdgeScroller;
  private readonly rings: SnapRings;

  constructor(private readonly context: TransportToolContext, private readonly rules: RouteRules<Plan>) {
    this.edgeScroller = new EdgeScroller(context);
    this.rings = new SnapRings(context.markerParent, context.groundHeightAt);
    context.overlay.showHeightGuide(true);
    this.showStartingPoints();
  }

  /** One finger always draws, from wherever it goes down. */
  claimDrag(startScreenPoint: Vector2): boolean {
    const tile = this.tileAt(startScreenPoint);
    if (tile === null) {
      return false;
    }
    this.begin('dragging', tile);
    this.path = new FingerPath(tile);
    this.lastScreenPoint = startScreenPoint.clone();
    this.announce();
    return true;
  }

  dragMove(screenPoint: Vector2): void {
    this.lastScreenPoint = screenPoint.clone();
    this.followFinger();
  }

  /** Lifting the finger builds what the ghost shows; a second finger landing (cancelled) builds nothing. */
  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    this.edgeScroller.stop();
    if (cancelled || this.stage !== 'dragging') {
      this.cancel();
      return;
    }
    this.lastScreenPoint = screenPoint.clone();
    this.followFinger();
    if (this.needsRoute) {
      this.reroute();
    }
    if (this.willBuild()) {
      this.layRoute();
    } else {
      this.cancel();
    }
  }

  /** The first tap picks the start, the second the end; a tap beside the start drops it. */
  tap(screenPoint: Vector2): void {
    const tile = this.tileAt(screenPoint);
    if (tile === null) {
      return;
    }
    if (this.stage === 'choosingEnd' && this.start !== null) {
      if (tilesApart(tile, this.start) <= 1) {
        this.cancel();
        return;
      }
      this.stage = 'waitingToBuild';
      this.finger = tile;
      this.reroute();
      return;
    }
    this.begin('choosingEnd', tile);
    this.announce();
  }

  /** With a mouse, the route follows the pointer once a start is tapped, before the end is. */
  hover(screenPoint: Vector2): void {
    const tile = this.stage === 'choosingEnd' ? this.tileAt(screenPoint) : null;
    if (tile !== null && (this.finger === null || tilesApart(tile, this.finger) > 0)) {
      this.finger = tile;
      this.needsRoute = true;
    }
  }

  advance(deltaSeconds: number): void {
    this.rings.advance(deltaSeconds);
    if (this.stage === 'dragging' && this.lastScreenPoint !== null && this.edgeScroller.advance(this.lastScreenPoint, deltaSeconds)) {
      this.followFinger();
    }
    if (this.needsRoute) {
      this.reroute();
    }
    this.secondsSinceStartingPoints += deltaSeconds;
    if (this.secondsSinceStartingPoints >= startingPointsRefreshSeconds) {
      this.showStartingPoints();
    }
  }

  /** A route the goal card suggests, waiting for "Build it" exactly as planned. */
  showSuggested(drawnTiles: readonly TileCoordinate[]): void {
    const [first] = drawnTiles;
    if (first === undefined) {
      return;
    }
    this.begin('waitingToBuild', first);
    this.finger = drawnTiles[drawnTiles.length - 1] ?? first;
    this.route = this.rules.planDrawn(drawnTiles);
    this.showRoute();
  }

  build(): TransportCommandResult | null {
    return this.stage === 'waitingToBuild' && this.willBuild() ? this.layRoute() : null;
  }

  cancel(): void {
    this.stage = null;
    this.start = null;
    this.finger = null;
    this.path = null;
    this.route = null;
    this.needsRoute = false;
    this.lastScreenPoint = null;
    this.rules.clear();
    this.rings.clear();
    this.context.announcePreview(null);
  }

  dispose(): void {
    this.cancel();
    this.rules.dispose();
    this.rings.dispose();
    this.context.overlay.showHeightGuide(false);
    this.context.overlay.hideTiles();
  }

  private begin(stage: RouteStage, start: TileCoordinate): void {
    this.stage = stage;
    this.start = start;
    this.finger = null;
    this.path = null;
    this.route = null;
    this.needsRoute = false;
    this.rules.clear();
    this.rings.show([{ kind: 'start', tile: start }]);
  }

  private followFinger(): void {
    const point = this.lastScreenPoint === null ? null : this.context.picker.groundPointAt(this.lastScreenPoint);
    if (point !== null && this.path !== null && this.path.follow(point.x, point.z)) {
      this.finger = this.path.finger;
      this.needsRoute = true;
    }
  }

  private reroute(): void {
    this.needsRoute = false;
    if (this.start === null || this.finger === null) {
      return;
    }
    this.route = this.rules.route({ from: this.start, to: this.finger, through: this.path?.through ?? [] });
    this.showRoute();
  }

  private showRoute(): void {
    if (this.route === null) {
      return;
    }
    this.rules.show(this.route);
    const startRing: SnapRing[] = this.start === null || !this.route.isBuildable ? [] : [{ kind: 'start', tile: this.start }];
    const hasSnapAtStart = this.route.notes.some((note) => this.start !== null && tilesApart(note.tile, this.start) <= 1);
    this.rings.show([...(hasSnapAtStart ? [] : startRing), ...this.route.notes]);
    this.announce();
  }

  /** Buildable, at least two tiles long, and not a drag that came back to where it began (unless it closes a loop). */
  private willBuild(): boolean {
    const route = this.route;
    if (route === null || !route.isBuildable || route.lengthTiles === 0 || route.routeTiles.length < 2) {
      return false;
    }
    const closesLoop = route.notes.some((note) => note.kind === 'closesLoop');
    return closesLoop || this.path === null || !this.path.isBackAtStart;
  }

  private layRoute(): TransportCommandResult | null {
    if (this.route === null) {
      return null;
    }
    const routeTiles = this.route.routeTiles;
    const result = this.rules.lay(routeTiles);
    if (result.done) {
      this.builtEnd = routeTiles[routeTiles.length - 1] ?? null;
      this.context.announceUndoable(result.createdId === null ? null : { tool: this.rules.tool, worksId: result.createdId });
    }
    this.context.announceOutcome({ tool: this.rules.tool, result });
    this.cancel();
    this.showStartingPoints();
    return result;
  }

  private showStartingPoints(): void {
    this.secondsSinceStartingPoints = 0;
    const points = this.rules.startingPoints();
    this.context.overlay.showTiles([], this.builtEnd === null ? points : [...points, this.builtEnd]);
  }

  private tileAt(screenPoint: Vector2): TileCoordinate | null {
    const point = this.context.picker.groundPointAt(screenPoint);
    return point === null ? null : { column: Math.round(point.x), row: Math.round(point.z) };
  }

  private announce(): void {
    if (this.stage === null || this.start === null) {
      this.context.announcePreview(null);
      return;
    }
    const fields = { stage: this.stage, start: this.start, finger: this.finger, willBuild: this.willBuild() };
    this.context.announcePreview(this.rules.previewOf(fields, this.route));
  }
}
