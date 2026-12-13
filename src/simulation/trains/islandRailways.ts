// Each island's railway in the GameState: made the first time track is
// drawn there, and handed the game's id counter so railway ids are unique
// across the game (see entityIds).

import { issueEntityId, type IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { createEmptyLoopRailway, type IssueLoopRailwayId, type LoopRailway } from '../loopRailway';

/** The island's railway, made empty if the island has none yet. */
export function railwayOfIsland(state: GameState, islandId: IslandId): LoopRailway {
  const known = state.railways[islandId];
  if (known !== undefined) {
    return known;
  }
  const railway = createEmptyLoopRailway(islandId);
  state.railways[islandId] = railway;
  return railway;
}

/** The railway's ids come from the game's own counter. */
export function issueRailwayIdFor(state: GameState): IssueLoopRailwayId {
  return (category) => issueEntityId(state, category);
}
