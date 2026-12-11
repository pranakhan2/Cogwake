// Production system: advances every producer that has workers on site
// (activity 'atWork' at it). Each tick adds tickSeconds × (workers on site ÷
// worker posts), slowed by hungryWorkSpeedFactor for hungry workers, to
// production.progressSeconds. Takes a cycle's inputs from the building's own
// storage when the cycle starts and stores the outputs when it completes;
// records production.stall when it cannot proceed.
//
// STUB: the signature and place in the tick order (see Simulation.ts) are
// final; the body is still to be written.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';

export function advanceProduction(_state: GameState, _data: GameData): void {
  // Not yet implemented.
}
