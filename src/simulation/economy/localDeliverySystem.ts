// Local delivery system: moves goods between buildings and the stations,
// depots and harbours whose catchment radius they lie in. Producer output is
// collected into a serving storehouse or station (a storehouse receiving it
// adds to statistics.resourcesDeliveredToStorehouses); consumer inputs (such
// as the smelter's ore and wood) are supplied from them. This is how the first
// wood reaches the home depot before there is any railway.
//
// STUB: the signature and place in the tick order (see Simulation.ts) are
// final; the body is still to be written.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';

export function deliverWithinCatchments(_state: GameState, _data: GameData): void {
  // Not yet implemented.
}
