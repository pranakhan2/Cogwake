// The typed interface between the map's railway and road tools and the
// game's interface. The interface picks a tool; the world shows a live
// preview as the player drags and announces it on `previewChanged` (the
// rules' own plan, with its cost, climbs, bridges and first refusal), and
// the interface offers confirm and cancel. Picking a train announces it on
// `trainPicked` and selects it.
//
// Drawing rules (docs/GAME_DESIGN.md sections 8 and 11):
// - One finger, or the left mouse button, draws. Two fingers pan, pinch to
//   zoom and twist to turn, as always; a second finger landing mid-drag ends
//   the stroke and keeps it if it already covers two tiles.
// - With a mouse, the middle button (or the right button with Shift) pans,
//   the right button turns and the wheel zooms. Holding the pointer within
//   40 pixels of a screen edge while drawing scrolls the map that way.
// - Letting go leaves the stretch pending, as a ghost, until confirm or
//   cancel. A new stroke that starts on the pending stretch's last tile
//   extends it; anywhere else it starts afresh.
// - showPlan puts a route the game suggests on the map as if the player had
//   just drawn it: pending, with its ghost and figures, for them to build,
//   carry on or replace with their own.

import type { TileCoordinate } from '../../../simulation';
import type { StationRefusal, TrackPlan, TrackRefusal, TrackRemovalPlan, TrainId } from '../../../simulation/railway';
import type { RoadPlan, RoadRefusal, RoadTile } from '../../../simulation/roads';
import type { Signal } from '../../../session/Signal';
import type { TransportCommandResult } from '../../transportWorld';

export type TransportToolKind = 'drawTrack' | 'drawRoad' | 'placeStation' | 'pickTrain' | 'removeTrack' | 'removeRoad';

/** The tools worked by dragging a stroke, which can be handed a ready-drawn one. */
export type StrokeToolKind = 'drawTrack' | 'drawRoad' | 'removeTrack' | 'removeRoad';

export type TransportPreview =
  | {
      readonly tool: 'drawTrack';
      readonly plan: TrackPlan;
      /** Where the ghost turns red and the refusal marker stands, or null when the stretch can be built. */
      readonly firstRefusal: TrackRefusal | null;
      /** True once the finger has lifted and the stretch waits for confirm or cancel. */
      readonly isPending: boolean;
    }
  | { readonly tool: 'drawRoad'; readonly plan: RoadPlan; readonly firstRefusal: RoadRefusal | null; readonly isPending: boolean }
  | { readonly tool: 'removeTrack'; readonly plan: TrackRemovalPlan; readonly isPending: boolean }
  | { readonly tool: 'removeRoad'; readonly tiles: readonly RoadTile[]; readonly isPending: boolean }
  | { readonly tool: 'placeStation'; readonly tile: TileCoordinate; readonly refusal: StationRefusal | 'tileReserved' | null };

export interface TransportCommandOutcome {
  readonly tool: TransportToolKind;
  readonly result: TransportCommandResult;
}

export interface TransportTools {
  /** The tool in use, or null while the map is browsing as usual. */
  readonly tool: TransportToolKind | null;
  readonly toolChanged: Signal;
  /** Switches tool (dropping any pending stretch), or back to browsing with null. */
  useTool(tool: TransportToolKind | null): void;
  /** What the active tool would do now: a plan being drawn or pending, a removal, or a station site. */
  readonly preview: TransportPreview | null;
  readonly previewChanged: Signal<TransportPreview | null>;
  /** Takes up the stroke tool (if not in use) and leaves these tiles pending, as though just drawn. */
  showPlan(tool: StrokeToolKind, drawnTiles: readonly TileCoordinate[]): void;
  /** Asks the rules to build or remove what is pending. Null when nothing is pending. */
  confirm(): TransportCommandResult | null;
  /** Drops what is pending; the tool stays in use. */
  cancel(): void;
  /** Every command a tool sent, with its result, including a station placed by a tap. */
  readonly commandFinished: Signal<TransportCommandOutcome>;
  readonly trainPicked: Signal<TrainId>;
}
