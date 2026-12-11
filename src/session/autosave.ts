// The single autosave slot, kept in the browser's localStorage. Storage can
// be unavailable (private browsing, full quota), so every access tolerates failure.

import { loadGameFromJson, saveGameToJson, type GameState } from '../simulation';

const autosaveStorageKey = 'cogwake.autosave';

export function readAutosave(): GameState | null {
  try {
    const json = window.localStorage.getItem(autosaveStorageKey);
    if (json === null) {
      return null;
    }
    const result = loadGameFromJson(json);
    return result.loaded ? result.state : null;
  } catch {
    return null;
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
