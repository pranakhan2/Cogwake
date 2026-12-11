// Which goal unlocks a building, for the padlocked cards in the build menu.

import type { BuildingKind, GameData } from '../../game-data';
import { buildMenuText, milestoneText, milestoneWords } from '../text';

/** "Unlocks with goal 3: The iron horse"; plain "Locked" for a building no goal unlocks. */
export function lockedNoteFor(data: GameData, kind: BuildingKind): string {
  const goalIndex = goalUnlocking(data, kind);
  const milestone = data.milestones[goalIndex];
  return milestone === undefined ? buildMenuText.locked : milestoneText.unlockedBy(goalIndex + 1, milestoneWords[milestone.id].title);
}

/** The index of the goal that unlocks the building; -1 if none does. */
export function goalUnlocking(data: GameData, kind: BuildingKind): number {
  return data.milestones.findIndex((milestone) => milestone.unlocksBuildings.includes(kind));
}
