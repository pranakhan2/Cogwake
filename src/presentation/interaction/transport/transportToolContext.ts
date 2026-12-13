// What every railway and road tool needs: the map picker and ground, the
// transport world and its commands, a way to scroll the map from its edges,
// and the channels it reports on (previews, finished commands, works that
// can be undone, picked trains).

import type { Object3D, Vector2 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { LoopTrainId as TrainId } from '../../../simulation/loopRailway';
import type { Selection } from '../../../session/InteractionState';
import type { MapPicker } from '../../camera/MapPicker';
import type { TransportCommandResult, TransportSource } from '../../transportWorld';
import type { GroundOverlay } from '../../world/GroundOverlay';
import type { InteractionModeHandler } from '../interactionContext';
import type { TransportCommandOutcome, TransportPreview, UndoableWorks } from './transportTools';

export interface TransportToolContext {
  readonly picker: MapPicker;
  readonly overlay: GroundOverlay;
  readonly markerParent: Object3D;
  readonly groundHeightAt: (x: number, z: number) => number;
  readonly transport: TransportSource;
  /** Size of the drawing area in CSS pixels, for scrolling near its edges. */
  readonly viewportPixels: Vector2;
  /** Moves the camera over the ground by this much, in tiles. */
  panView(deltaX: number, deltaZ: number): void;
  select(selection: Selection | null): void;
  announcePreview(preview: TransportPreview | null): void;
  announceOutcome(outcome: TransportCommandOutcome): void;
  /** Works a drag just started, or null once they can no longer be undone from here. */
  announceUndoable(works: UndoableWorks | null): void;
  announceTrainPicked(trainId: TrainId): void;
  /** Tiles the goal card suggests drawing track out to and back, ringed while the track tool is in use. */
  suggestedTrackPoints(): readonly TileCoordinate[];
}

export interface TransportToolHandler extends InteractionModeHandler {
  /** Builds or takes up what waits for it; null when nothing waits. */
  build(): TransportCommandResult | null;
  cancel(): void;
  /** Stroke tools only: shows these tiles, waiting for `build`, as the game suggests them. */
  showSuggested?(drawnTiles: readonly TileCoordinate[]): void;
}
