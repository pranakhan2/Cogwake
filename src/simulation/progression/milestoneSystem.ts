// Milestone system: measures the current milestone's condition (see
// MilestoneCondition in game-data/milestones), stores the measure in
// progression.currentMilestoneProgress, and when it is met appends the
// milestone to progression.completedMilestoneIds, which unlocks its buildings
// (see progression/unlocks). One milestone completes per tick at most.
//
// STUB: the signature and place in the tick order (see Simulation.ts) are
// final; the body is still to be written.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';

export function checkMilestones(_state: GameState, _data: GameData): void {
  // Not yet implemented.
}
