// How a game session begins. From the main menu: continue the autosave, or
// draw up a new world at a chosen complexity. From an address that names a
// seed: the autosave if it is that world, otherwise a new world from the
// seed. Either way a continued game is played at the complexity it was
// started at, and a save too old to convert is set aside with the reason
// remembered, so the interface can say so.

import { gameData } from '../game-data';
import { defaultComplexityLevel, type ComplexityLevel } from '../game-data/complexity';
import { createNewGame, Simulation, type GameState } from '../simulation';
import { readAutosave } from './autosave';
import { gameDataAtComplexity } from './complexityGameData';
import { GameSession } from './GameSession';
import { readSavedComplexity, writeSavedComplexity } from './savedComplexity';
import { pickRandomSeed, type StartOptions } from './startOptions';

export function startGameSession(options: StartOptions): GameSession {
  const autosave = readAutosave(gameData);
  const continued = autosave.kind === 'game' && (options.requestedSeed === null || autosave.state.seed === options.requestedSeed);
  const session = continued
    ? continueSavedGame(autosave.state)
    : startNewGameSession(options.requestedSeed ?? pickRandomSeed(), defaultComplexityLevel);
  if (autosave.kind === 'tooOldToConvert') {
    session.noteStartedAfresh('saveTooOldToConvert');
  }
  return session;
}

/** Carries on with a world read from the autosave, at the complexity it was started at. */
export function continueSavedGame(savedState: GameState): GameSession {
  const data = gameDataAtComplexity(gameData, readSavedComplexity());
  return new GameSession(new Simulation(savedState, data), true);
}

/**
 * Draws up a new world and saves it at once, replacing any earlier save, so
 * the new game is the one Continue offers even if the page closes straight away.
 */
export function startNewGameSession(seed: number, complexity: ComplexityLevel): GameSession {
  const data = gameDataAtComplexity(gameData, complexity);
  const state = createNewGame(seed, data);
  writeSavedComplexity(complexity);
  const session = new GameSession(new Simulation(state, data), true);
  session.saveNow();
  return session;
}
