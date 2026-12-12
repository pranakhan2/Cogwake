// What every railway and road tool needs: the map picker and ground, the
// transport world and its commands, a way to scroll the map from its edges,
// and the channels it reports on (previews, finished commands, picked trains).

import type { Object3D, Vector2 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { TrainId } from '../../../simulation/railway';
import type { Selection } from '../../../session/InteractionState';
import type { MapPicker } from '../../camera/MapPicker';
import type { TransportCommandResult, TransportSource } from '../../transportWorld';
import type { GroundOverlay } from '../../world/GroundOverlay';
import type { InteractionModeHandler } from '../interactionContext';
import type { TransportCommandOutcome, TransportPreview } from './transportTools';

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
  announceTrainPicked(trainId: TrainId): void;
}

export interface TransportToolHandler extends InteractionModeHandler {
  confirm(): TransportCommandResult | null;
  cancel(): void;
  /** Stroke tools only: leaves these tiles pending, as though just drawn. */
  showPending?(drawnTiles: readonly TileCoordinate[]): void;
}
