// Ship system: sails each sea route's ship along its water path at steamship
// speed, docking at each end for dockDurationSeconds. When docked it unloads
// its whole cargo into the harbour (adding to
// statistics.resourcesDeliveredToStorehouses), then loads the goods named in
// the manifest for the direction it is about to sail, up to cargoCapacityUnits,
// from the harbour. Updates ship.position.
//
// STUB: the signature and place in the tick order (see Simulation.ts) are
// final; the body is still to be written.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';

export function advanceShips(_state: GameState, _data: GameData): void {
  // Not yet implemented.
}
