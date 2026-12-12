// The single autosave slot, kept in the browser's localStorage. Storage can
// be unavailable (private browsing, full quota), so every access tolerates failure.

import type { GameData } from '../game-data';
import { loadGameFromJson, saveGameToJson, type GameState } from '../simulation';

const autosaveStorageKey = 'cogwake.autosave';

/**
 * What the autosave slot held: nothing, a game to continue, or a save from
 * before the hand-drawn railway that could not be converted, which the
 * player is told about kindly before a fresh world starts.
 */
export type AutosaveReading =
  | { readonly kind: 'none' }
  | { readonly kind: 'game'; readonly state: GameState }
  | { readonly kind: 'tooOldToConvert' };

export function readAutosave(data: GameData): AutosaveReading {
  try {
    const json = window.localStorage.getItem(autosaveStorageKey);
    if (json === null) {
      return { kind: 'none' };
    }
    const result = loadGameFromJson(json, data);
    if (result.loaded) {
      return { kind: 'game', state: result.state };
    }
    return result.problem === 'tooOldToConvert' ? { kind: 'tooOldToConvert' } : { kind: 'none' };
  } catch {
    return { kind: 'none' };
  }
}

export function writeAutosave(state: GameState): void {
  try {
    window.localStorage.setItem(autosaveStorageKey, saveGameToJson(state));
  } catch {
    // Saving is a convenience; a failed save must never interrupt play.
  }
}

export function deleteAutosave(): void {
  try {
    window.localStorage.removeItem(autosaveStorageKey);
  } catch {
    // Nothing to delete if storage is unavailable.
  }
}
