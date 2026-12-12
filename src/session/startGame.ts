// Decides which world a normal game starts with: the autosave if there is one
// (and it matches any seed the address asks for), otherwise a new world from
// the requested seed or a random one. A save too old to convert is set
// aside, and the session remembers why, so the interface can say so.

import { gameData } from '../game-data';
import { createNewGame, Simulation, type GameState } from '../simulation';
import { readAutosave } from './autosave';
import { GameSession } from './GameSession';
import { pickRandomSeed, type StartOptions } from './startOptions';

export function startGameSession(options: StartOptions): GameSession {
  const autosave = readAutosave(gameData);
  const continued = autosave.kind === 'game' && (options.requestedSeed === null || autosave.state.seed === options.requestedSeed);
  const state: GameState = continued ? autosave.state : createNewGame(options.requestedSeed ?? pickRandomSeed());
  const session = new GameSession(new Simulation(state), true);
  if (autosave.kind === 'tooOldToConvert') {
    session.noteStartedAfresh('saveTooOldToConvert');
  }
  return session;
}
