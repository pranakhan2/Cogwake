// Commuting system: runs each worker's day. At home, rest for restLengthSeconds,
// then plan a Journey to work; at work, count down shiftLengthSeconds, then
// plan a Journey home. Moves walking workers along their leg at
// walkingSpeedTilesPerSecond and updates worker.position; when a walking leg
// ends at a boarding station, switches to 'waitingForTrain'. Boarding and
// alighting are done by the train system, which hands the worker back by
// advancing journey.currentLegIndex and setting 'walking'. Sends idle workers
// home, and idles workers whose journey destination no longer exists.
//
// STUB: the signature and place in the tick order (see Simulation.ts) are
// final; the body is still to be written.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';

export function advanceCommuting(_state: GameState, _data: GameData): void {
  // Not yet implemented.
}
