// What every interaction mode needs to read the map and act on it, and the
// shape every mode takes: it hears the map's gestures, animates its own
// markers each frame and cleans them up when the mode ends.

import type { Object3D } from 'three';
import type { GameSession } from '../../session/GameSession';
import type { InteractionState, Selection } from '../../session/InteractionState';
import type { MapGestureListener } from '../camera/MapGestures';
import type { MapPicker } from '../camera/MapPicker';
import type { GroundOverlay } from '../world/GroundOverlay';

export interface InteractionContext {
  readonly session: GameSession;
  readonly interaction: InteractionState;
  readonly picker: MapPicker;
  readonly overlay: GroundOverlay;
  /** Where modes add their own markers (ghost buildings, rubber bands). */
  readonly markerParent: Object3D;
  readonly groundHeightAt: (x: number, z: number) => number;
  /** The model showing a selection, for markers that follow it. */
  readonly objectForSelection: (selection: Selection) => Object3D | null;
}

export interface InteractionModeHandler extends MapGestureListener {
  advance(deltaSeconds: number): void;
  /** Called when the mode ends: remove markers and overlays. */
  dispose(): void;
}
