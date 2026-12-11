// Saving a GameState to JSON text and loading it back. The GameState is
// plain data, so a save is the state itself wrapped with a format version.
// When the GameState shape changes incompatibly, raise the version and add
// an upgrade step here for older saves.

import type { GameState } from '../GameState';
import { copyOfStatistics, emptyStatistics } from '../statistics';

/**
 * Version 2 added progression.countsWhenMilestoneBegan, from which counted
 * milestones measure, and statistics.mealsEatenInCottages.
 */
export const currentSaveFormatVersion = 2;

interface SaveFile {
  readonly saveFormatVersion: number;
  readonly state: GameState;
}

export type LoadProblem = 'notJson' | 'notASaveFile' | 'unsupportedVersion';

export type LoadResult =
  | { readonly loaded: true; readonly state: GameState }
  | { readonly loaded: false; readonly problem: LoadProblem };

export function saveGameToJson(state: GameState): string {
  const saveFile: SaveFile = { saveFormatVersion: currentSaveFormatVersion, state };
  return JSON.stringify(saveFile);
}

export function loadGameFromJson(json: string): LoadResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { loaded: false, problem: 'notJson' };
  }
  if (!isRecord(parsed) || typeof parsed.saveFormatVersion !== 'number' || !looksLikeGameState(parsed.state)) {
    return { loaded: false, problem: 'notASaveFile' };
  }
  if (parsed.saveFormatVersion === 1) {
    return { loaded: true, state: upgradeFromVersionOne(parsed.state) };
  }
  if (parsed.saveFormatVersion !== currentSaveFormatVersion) {
    return { loaded: false, problem: 'unsupportedVersion' };
  }
  return { loaded: true, state: parsed.state };
}

/**
 * A version 1 game counted every milestone from the start of the game. The
 * first milestone still does; a later one starts counting from the moment
 * the save is loaded, which costs the player a little progress at most.
 */
function upgradeFromVersionOne(state: GameState): GameState {
  const statistics = { ...emptyStatistics(), ...state.statistics };
  const isOnFirstMilestone = state.progression.completedMilestoneIds.length === 0;
  const countsWhenMilestoneBegan = isOnFirstMilestone ? emptyStatistics() : copyOfStatistics(statistics);
  return { ...state, statistics, progression: { ...state.progression, countsWhenMilestoneBegan } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A shallow check of the top-level fields; a save written by this game always passes. */
function looksLikeGameState(value: unknown): value is GameState {
  if (!isRecord(value)) {
    return false;
  }
  const numberFields = ['seed', 'tick', 'nextEntityNumber', 'randomState'];
  const recordFields = [
    'map',
    'islands',
    'buildings',
    'workers',
    'trackSegments',
    'trainLines',
    'seaRoutes',
    'progression',
    'statistics',
  ];
  return (
    numberFields.every((field) => typeof value[field] === 'number') &&
    recordFields.every((field) => isRecord(value[field])) &&
    isRecord(value.map) &&
    Array.isArray(value.map.tiles)
  );
}
