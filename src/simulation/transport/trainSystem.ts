// Train system: moves each line's train along its route at the train's speed,
// shuttling from end to end and stopping at every stop for stopDurationSeconds.
// At a stop it unloads cargo bound there, loads producer output waiting on the
// platform towards any stop that accepts it (a consumer that needs it or a
// storehouse), loads consumer supplies (smelter inputs, cottage food) from
// storehouses towards the stop serving the consumer, and boards and sets down
// passengers. Updates train.position and statistics.cargoUnitsDeliveredByTrain.
//
// STUB: the signature and place in the tick order (see Simulation.ts) are
// final; the body is still to be written.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';

export function advanceTrains(_state: GameState, _data: GameData): void {
  // Not yet implemented.
}
