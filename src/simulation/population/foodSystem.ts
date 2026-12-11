// Food system: food is a pooled need per cottage. Each cottage refills its
// pantry (its storage) from a depot, harbour or station within walking range,
// and eats foodEatenPerMinute from the pantry, tracked by
// housing.fedSecondsRemaining. Sets housing.residentsAreFed: fed workers work
// at full speed, hungry ones at hungryWorkSpeedFactor. Nobody starves or leaves.
//
// STUB: the signature and place in the tick order (see Simulation.ts) are
// final; the body is still to be written.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';

export function feedCottages(_state: GameState, _data: GameData): void {
  // Not yet implemented.
}
