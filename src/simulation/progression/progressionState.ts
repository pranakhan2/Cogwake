// GameState types for the milestone chain.

import type { MilestoneId } from '../../game-data';
import type { Statistics } from '../statistics';

export interface MilestoneProgress {
  /** How much of the current milestone's measure has been reached, capped at `required`. */
  achieved: number;
  required: number;
}

export interface ProgressionState {
  /** In the order they were completed, which is chain order. */
  completedMilestoneIds: MilestoneId[];
  /**
   * Progress towards the first milestone not yet completed, refreshed every
   * tick by the milestone system. Null once the whole chain is complete.
   */
  currentMilestoneProgress: MilestoneProgress | null;
  /**
   * The running totals as they stood when the current milestone became
   * current. Counted milestones measure from here, so goods delivered,
   * carried or eaten earlier do not count towards them.
   */
  countsWhenMilestoneBegan: Statistics;
}
