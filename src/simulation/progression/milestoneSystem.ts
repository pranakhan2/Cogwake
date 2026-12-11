// Milestone system: measures the current milestone's condition (see
// MilestoneCondition in game-data/milestones), stores the measure in
// progression.currentMilestoneProgress, and when it is met appends the
// milestone to progression.completedMilestoneIds, which unlocks its buildings
// (see progression/unlocks). One milestone completes per tick at most.
// Completing one also notes the running totals, so the next milestone's
// counted goals start from zero.
//
// After a completion the progress shown is already that of the next
// milestone, so the banner never shows a finished goal.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { measureMilestoneCondition } from './milestoneMeasures';
import { copyOfStatistics } from '../statistics';
import type { MilestoneProgress } from './progressionState';
import { currentMilestone } from './unlocks';

export function checkMilestones(state: GameState, data: GameData): void {
  const milestone = currentMilestone(state, data);
  if (milestone === null) {
    state.progression.currentMilestoneProgress = null;
    return;
  }
  const progress = progressTowards(state, data);
  if (progress !== null && progress.achieved >= progress.required) {
    state.progression.completedMilestoneIds.push(milestone.id);
    state.progression.countsWhenMilestoneBegan = copyOfStatistics(state.statistics);
  }
  state.progression.currentMilestoneProgress = progressTowards(state, data);
}

/** Progress towards the current milestone, capped at what it requires; null once the chain is complete. */
function progressTowards(state: GameState, data: GameData): MilestoneProgress | null {
  const milestone = currentMilestone(state, data);
  if (milestone === null) {
    return null;
  }
  const measure = measureMilestoneCondition(state, data, milestone.condition);
  return { achieved: Math.min(measure.achieved, measure.required), required: measure.required };
}
