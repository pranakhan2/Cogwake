// The typed interface between the map's railway and road tools and the
// game's interface. The interface picks a tool; the world shows what the
// tool would do as a ghost and announces it on `previewChanged`, and the
// interface shows its cost, what it snaps onto and why it stops short.
//
// Drawing rules (docs/GAME_DESIGN.md sections 8 and 11):
// - Drawing track or a road is a rubber band: the finger going down sets the
//   start, and while it moves the game works out the route from there to the
//   tile under the finger (steered by the way the finger went) and shows it.
//   The ghost is exactly what will be built.
// - Lifting the finger starts the works for the route shown, unless it is
//   shorter than two tiles or ended back beside its start. The tool stays in
//   use, so the next drag from the new end carries the line on, and the
//   works just started can be undone for a short while.
// - Tap a start and then an end to plan without dragging; the route waits
//   for `build` ("Build it"). The goal card's suggested routes wait the same
//   way (`showPlan`).
// - Drawing track lays the stretch along the finger's own trail, from open
//   ground, an open end of unfinished track or track in service. New track
//   is dormant (no trains, no direction) until its line is a loop: closed on
//   itself, or with both ends joined to track in service. Then it wakes and
//   trains may run on it. The open ends of dormant lines are ringed as
//   places to carry on from.
// - Taking up road: drag along it; the stretch between where the finger
//   went down and where it is lights up red. Lifting takes it up, or for a
//   long stretch waits for `build`.
// - The Remove tool takes up road the same way, and takes away a building,
//   station, train or stretch of track (a dormant line whole; track in
//   service junction to junction, leaving whatever it breaks off a loop
//   dormant) tapped twice: the first tap marks it in red and
//   names what comes back.
// - Two fingers pan, pinch and turn the map as always, even mid-plan; a
//   second finger landing during a one-finger drag cancels the drag.
// - With a mouse, the middle button (or the right button with Shift) pans,
//   the right button turns and the wheel zooms. Holding the pointer within
//   40 pixels of a screen edge while dragging scrolls the map that way.

import type { RemovalTarget, RouteStop, StationPlacementRefusal, TileCoordinate } from '../../../simulation';
import type { LoopTrainId, StretchPlan } from '../../../simulation/loopRailway';
import type { RoadPlan, RoadStretch } from '../../../simulation/roads';
import type { Signal } from '../../../session/Signal';
import type { TransportCommandResult } from '../../transportWorld';

export type TransportToolKind = 'drawTrack' | 'drawRoad' | 'placeStation' | 'pickTrain' | 'removeRoad' | 'remove';

/** The tools that draw a route. */
export type RouteToolKind = 'drawTrack' | 'drawRoad';

/** The tools worked by dragging, which can be handed a ready-drawn route or stretch. */
export type StrokeToolKind = RouteToolKind | 'removeRoad';

/** What a route snaps onto or passes on its way, ringed on the map and named beside it. */
export type RouteNoteKind = 'leavesTrack' | 'rejoinsTrack' | 'closesLoop' | 'joinsRoad' | 'levelCrossing' | 'bridge';

export interface RouteNote {
  readonly kind: RouteNoteKind;
  readonly tile: TileCoordinate;
}

/**
 * - dragging: the finger is down; lifting it builds.
 * - choosingEnd: a start was tapped; the next tap picks the end.
 * - waitingToBuild: the route (tapped, or suggested by the goal card) waits for "Build it".
 */
export type RouteStage = 'dragging' | 'choosingEnd' | 'waitingToBuild';

interface RoutePreviewOf<Tool extends RouteToolKind, Plan> {
  readonly tool: Tool;
  readonly stage: RouteStage;
  /** Where the finger went down, or the tapped start. */
  readonly start: TileCoordinate;
  /** The tile under the finger (or the tapped end), where the cost tag floats; null before there is one. */
  readonly finger: TileCoordinate | null;
  /** The route offered; null while only the start is chosen. */
  readonly plan: Plan | null;
  /** Why the route stops short of the finger (or cannot be paid for). */
  readonly stop: RouteStop | null;
  readonly notes: readonly RouteNote[];
  /** True when lifting the finger (or "Build it") would start works: buildable, two tiles or more, not back at its start. */
  readonly willBuild: boolean;
}

/** For track, the plan is the stretch along the finger, and what its line will do once built (outlook). */
export type TrackRoutePreview = RoutePreviewOf<'drawTrack', StretchPlan>;
export type RoadRoutePreview = RoutePreviewOf<'drawRoad', RoadPlan>;

export interface RemovalPreviewOf<Tool extends 'removeRoad', Plan> {
  readonly tool: Tool;
  /** True once the finger has lifted over a stretch long enough to ask first; it waits for `build`. */
  readonly isWaiting: boolean;
  readonly finger: TileCoordinate | null;
  readonly plan: Plan;
}

/** A building, station, train or stretch of track the Remove tool marked with a tap; a second tap (or `build`) takes it away. */
export interface PickedRemovalPreview {
  readonly tool: 'remove';
  readonly target: RemovalTarget;
  /** Where it stands, where the tag floats. */
  readonly finger: TileCoordinate;
}

export type TransportPreview =
  | TrackRoutePreview
  | RoadRoutePreview
  | RemovalPreviewOf<'removeRoad', RoadStretch>
  | PickedRemovalPreview
  | { readonly tool: 'placeStation'; readonly tile: TileCoordinate; readonly refusal: StationPlacementRefusal | null };

export interface TransportCommandOutcome {
  readonly tool: TransportToolKind;
  readonly result: TransportCommandResult;
}

/** Works just started by a drag, which `undo` can still call off with everything paid back. */
export interface UndoableWorks {
  readonly tool: RouteToolKind;
  readonly worksId: string;
}

export interface TransportTools {
  /** The tool in use, or null while the map is browsing as usual. */
  readonly tool: TransportToolKind | null;
  readonly toolChanged: Signal;
  /** Switches tool (dropping any plan), or back to browsing with null. */
  useTool(tool: TransportToolKind | null): void;
  /** What the active tool would do now. */
  readonly preview: TransportPreview | null;
  readonly previewChanged: Signal<TransportPreview | null>;
  /** Takes up the tool (if not in use) with these tiles shown, waiting for `build`, as the game suggests them. */
  showPlan(tool: StrokeToolKind, drawnTiles: readonly TileCoordinate[]): void;
  /** Takes up the track tool with these tiles ringed (where the goal card suggests drawing out to and back), until the tool is put down. */
  suggestTrackPoints(tiles: readonly TileCoordinate[]): void;
  /** Builds or takes up what waits for it. Null when nothing waits. */
  build(): TransportCommandResult | null;
  /** Drops the plan or the tapped start; the tool stays in use. */
  cancel(): void;
  /** The works the last drag started, while they can still be undone. */
  readonly undoable: UndoableWorks | null;
  /** Calls off the works the last drag started, paying everything back. */
  undo(): TransportCommandResult | null;
  /** Where a tile's centre appears, in CSS pixels from the drawing area's top left; null when behind the camera. */
  tileOnScreen(tile: TileCoordinate): { readonly left: number; readonly top: number } | null;
  /** Every command a tool sent, with its result, including a station placed by a tap. */
  readonly commandFinished: Signal<TransportCommandOutcome>;
  readonly trainPicked: Signal<LoopTrainId>;
}
