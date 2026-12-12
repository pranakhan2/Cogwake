// What the autosave slot holds, as the main menu needs it: nothing, a save
// too old to convert (explained kindly, then treated as no save), or a game
// to continue with a line about where the player left off. Read once behind
// the splash, so Continue is instant and does not parse the save again.

import { gameData, type GameData } from '../../game-data';
import type { ComplexityLevel } from '../../game-data/complexity';
import { readAutosave, readSavedComplexity } from '../../session';
import type { GameState } from '../../simulation';
import { mainMenuText, milestoneWords } from '../text';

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

/** "Brassholm · Goal 3 of 9: A road inland · 42 min on the island". */
export function describeSavedGame(state: GameState, data: GameData): string {
  const homeIsland = Object.values(state.islands).find((island) => island.role === 'home');
  const completed = state.progression.completedMilestoneIds.length;
  const total = data.milestones.length;
  const current = data.milestones[completed];
  const goalLine = mainMenuText.goalReached(completed, total, current === undefined ? '' : milestoneWords[current.id].title);
  const minutes = Math.floor(state.tick / data.simulation.ticksPerSecond / 60);
  return mainMenuText.savedGameLine(homeIsland?.name ?? '', goalLine, mainMenuText.timeOnIsland(minutes));
}
