// The complexity level of the game in the autosave slot, kept beside it in
// localStorage so that Continue restores the level the game was started at.
// It is written whenever a new world is drawn up; a save without one (from
// before complexity levels existed) is played at the designed balance.

import { complexityLevels, defaultComplexityLevel, type ComplexityLevel } from '../game-data/complexity';

const savedComplexityStorageKey = 'cogwake.autosave.complexity';

export function readSavedComplexity(): ComplexityLevel {
  try {
    const stored = window.localStorage.getItem(savedComplexityStorageKey);
    return complexityLevels.find((level) => level === stored) ?? defaultComplexityLevel;
  } catch {
    return defaultComplexityLevel;
  }
}

export function writeSavedComplexity(level: ComplexityLevel): void {
  try {
    window.localStorage.setItem(savedComplexityStorageKey, level);
  } catch {
    // Without storage the level still applies to this game until the page closes.
  }
}
