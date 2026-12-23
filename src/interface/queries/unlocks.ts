// Which goal unlocks a building, for the padlocked cards in the build menu.

import type { BuildingKind, GameData } from '../../game-data';
import { chapterStandingOf, currentMilestone, type GameState } from '../../simulation';
import { buildMenuText, milestoneText, milestoneWords } from '../text';

/** "Unlocks with goal 3: The iron horse", or "Unlocks in chapter 2: The black isle" while an earlier chapter is played; plain "Locked" for a building no goal unlocks. */
export function lockedNoteFor(state: GameState, data: GameData, kind: BuildingKind): string {
  const milestone = data.milestones[goalUnlocking(data, kind)];
  const standing = milestone === undefined ? null : chapterStandingOf(state, data, milestone.id);
  if (milestone === undefined || standing === null) {
    return buildMenuText.locked;
  }
  const isLaterChapter = standing.chapter !== (currentMilestone(state, data)?.chapter ?? standing.chapter);
  return milestoneText.unlockedBy(standing.goalNumber, milestoneWords[milestone.id].title, isLaterChapter ? standing.chapter : null);
}

/** The index of the goal that unlocks the building; -1 if none does. */
export function goalUnlocking(data: GameData, kind: BuildingKind): number {
  return data.milestones.findIndex((milestone) => milestone.unlocksBuildings.includes(kind));
}
