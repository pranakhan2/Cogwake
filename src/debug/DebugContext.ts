// What every part of the debug mode shares: the running game, the world
// view (absent when WebGL failed), the sound, the movement recorder, frame
// timings, the testing clock and the record of debug modifications.

import type { SoundSwitch } from '../audio/soundSwitch';
import type { WorldView } from '../presentation';
import type { GameSession, Selection } from '../session';
import type { MovementRecorder } from './movements/MovementRecorder';
import type { MapOverlays } from './overlays/MapOverlays';
import type { FrameSampler } from './performance/FrameSampler';
import type { DebugClock } from './tools/DebugClock';
import type { DebugModifications } from './tools/DebugModifications';

export interface DebugHost {
  readonly session: GameSession;
  /** Null when the 3D world could not start and a plain sea stands in for it. */
  readonly worldView: WorldView | null;
  /** The game's sound, for the Sound section; absent where the game runs without it. */
  readonly sound?: SoundSwitch;
}

export interface DebugContext extends DebugHost {
  readonly recorder: MovementRecorder;
  readonly frames: FrameSampler;
  readonly clock: DebugClock;
  readonly modifications: DebugModifications;
  readonly overlays: MapOverlays;
  /** Selects the thing in the game, as a tap on it would, and glides the camera to it. */
  show(selection: Selection): void;
  /**
   * Runs a debug tool's change to the world, records the goods it moved as
   * made by debug, and marks the session as debug-modified.
   */
  applyDebugChange(change: () => string): string;
}
