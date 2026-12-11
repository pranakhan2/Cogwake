// Decides which world a normal game starts with: the autosave if there is one
// (and it matches any seed the address asks for), otherwise a new world from
// the requested seed or a random one.

import { createNewGame, Simulation, type GameState } from '../simulation';
import { readAutosave } from './autosave';
import { GameSession } from './GameSession';
import { pickRandomSeed, type StartOptions } from './startOptions';

export function startGameSession(options: StartOptions): GameSession {
  const state = continuedOrNewWorld(options.requestedSeed);
  return new GameSession(new Simulation(state), true);
}

function continuedOrNewWorld(requestedSeed: number | null): GameState {
  const autosave = readAutosave();
  const autosaveMatchesRequest = autosave !== null && (requestedSeed === null || autosave.seed === requestedSeed);
  if (autosaveMatchesRequest) {
    return autosave;
  }
  return createNewGame(requestedSeed ?? pickRandomSeed());
}
