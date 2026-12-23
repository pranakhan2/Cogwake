// What the autosave slot holds, as the main menu needs it: nothing, a save
// too old to convert (explained kindly, then treated as no save), or a game
// to continue with a line about where the player left off. Read once behind
// the splash, so Continue is instant and does not parse the save again.

import { gameData, type GameData } from '../../game-data';
import type { ComplexityLevel } from '../../game-data/complexity';
import { readAutosave, readSavedComplexity } from '../../session';
import { chapterStandingOf, currentMilestone, startingIslandId, type GameState } from '../../simulation';
import { mainMenuText, milestoneText, milestoneWords } from '../text';

export type SavedGame =
  | { readonly kind: 'none' }
  | { readonly kind: 'tooOldToConvert' }
  | { readonly kind: 'game'; readonly state: GameState; readonly complexity: ComplexityLevel; readonly description: string };

export function readSavedGame(): SavedGame {
  const reading = readAutosave(gameData);
  if (reading.kind !== 'game') {
    return reading;
  }
  return { kind: 'game', state: reading.state, complexity: readSavedComplexity(), description: describeSavedGame(reading.state, gameData) };
}

/** "Brassholm · Chapter 1 · Goal 3 of 8: A road inland · 42 min on the island". */
export function describeSavedGame(state: GameState, data: GameData): string {
  const homeIsland = state.islands[startingIslandId];
  const current = currentMilestone(state, data);
  const standing = current === null ? null : chapterStandingOf(state, data, current.id);
  const goalLine = current === null || standing === null ? mainMenuText.everyGoalReached : mainMenuText.currentGoal(milestoneText.step(standing), milestoneWords[current.id].title);
  const minutes = Math.floor(state.tick / data.simulation.ticksPerSecond / 60);
  return mainMenuText.savedGameLine(homeIsland?.name ?? '', goalLine, mainMenuText.timeOnIsland(minutes));
}
