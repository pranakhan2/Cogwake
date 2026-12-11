// Puts the tiles of a buildable plan into a railway's tile lists. Used by
// layTrack, and by planning on a copy to work out the lap time a change would
// give. Checking that the plan is buildable is planning's job, not this one's.

import type { IslandId } from '../entityIds';
import { createEmptyRailway, type IssueRailwayId, type Railway } from './railwayState';
import type { TrackPlan } from './trackPlan';
import { sameTile } from './tileSteps';

export interface AppliedPlan {
  readonly railway: Railway;
  /** The new branch's id, when the plan started one. */
  readonly newBranchId: string | null;
}

export function applyTrackPlan(
  railways: Record<IslandId, Railway>,
  plan: TrackPlan,
  issueId: IssueRailwayId,
): AppliedPlan | null {
  if (plan.islandId === null || plan.kind === null) {
    return null;
  }
  const railway = railways[plan.islandId] ?? createEmptyRailway(plan.islandId);
  railways[plan.islandId] = railway;
  const newTiles = plan.newTiles.map((trackTile) => ({ ...trackTile, tile: { ...trackTile.tile } }));
  const mainTiles = railway.mainLine.tiles;
  const startsAtFirstTile = mainTiles.length > 1 && sameTile(mainTiles[0]?.tile, plan.startsFrom ?? undefined);
  switch (plan.kind) {
    case 'firstTrack':
    case 'firstLoop':
      railway.mainLine = { tiles: newTiles, isLoop: plan.kind === 'firstLoop' };
      return { railway, newBranchId: null };
    case 'extendMainLine':
    case 'closeLoop':
      if (startsAtFirstTile) {
        mainTiles.unshift(...newTiles.reverse());
      } else {
        mainTiles.push(...newTiles);
      }
      railway.mainLine.isLoop = plan.kind === 'closeLoop';
      return { railway, newBranchId: null };
    case 'newBranch': {
      const id = issueId('branch');
      railway.branches[id] = { id, junctionTile: { ...(plan.startsFrom ?? { column: 0, row: 0 }) }, tiles: newTiles };
      return { railway, newBranchId: id };
    }
    case 'extendBranch': {
      const branch = Object.values(railway.branches).find((candidate) =>
        sameTile(candidate.tiles[candidate.tiles.length - 1]?.tile, plan.startsFrom ?? undefined),
      );
      branch?.tiles.push(...newTiles);
      return { railway, newBranchId: null };
    }
  }
}
