// Which way a train goes from a tile, given where it came from. Only
// junctions offer a choice:
// - arriving along the main line, a train either carries on along the main
//   line or turns up the branch (the caller decides, by the branch rule);
// - coming back down a branch, it turns onto the main line the way trains are
//   running (round the loop, or the convoy's heading), so a trip up a branch
//   never sets a train against the traffic.
// Everywhere else the rails lead on to the one other tile, or nowhere at a
// buffer stop.

import type { TileCoordinate } from '../world/worldState';
import { downstreamMainNeighbour, type RailwayLayout, trackNeighbours } from './railwayLayout';
import type { Branch, MainLineDirection } from './railwayState';
import { sameTile, tileKey } from './tileSteps';

export type BranchDecision = (branch: Branch) => boolean;

/**
 * The tile a train at `current`, having come from `previous`, moves on to;
 * null at a buffer stop. `direction` is the way trains run along the main line.
 */
export function nextTileFrom(
  layout: RailwayLayout,
  current: TileCoordinate,
  previous: TileCoordinate | null,
  direction: MainLineDirection,
  takesBranch: BranchDecision,
): TileCoordinate | null {
  const exits = trackNeighbours(layout, current).filter((neighbour) => !sameTile(neighbour, previous ?? undefined));
  const branch = layout.branchByJunctionKey.get(tileKey(current));
  if (branch === undefined || exits.length < 2) {
    return exits[0] ?? null;
  }
  const branchStart = branch.tiles[0]?.tile;
  const comesOffBranch = sameTile(previous ?? undefined, branchStart);
  if (comesOffBranch || previous === null) {
    return mainExitDownstream(layout, current, direction) ?? exits[0] ?? null;
  }
  const alongMainLine = exits.find((exit) => !sameTile(exit, branchStart)) ?? null;
  return takesBranch(branch) && branchStart !== undefined ? branchStart : alongMainLine;
}

function mainExitDownstream(layout: RailwayLayout, junction: TileCoordinate, direction: MainLineDirection): TileCoordinate | null {
  const place = layout.placeByKey.get(tileKey(junction));
  if (place?.line !== 'main') {
    return null;
  }
  return downstreamMainNeighbour({ ...layout.railway, mainLineDirection: direction }, place.index);
}

/** A branch is worth a train's trip if it is long enough to hold the whole train and has a station the train calls at. */
export function branchSuitsTrain(
  layout: RailwayLayout,
  branch: Branch,
  trainLength: number,
  skippedStationIds: readonly string[],
): boolean {
  const roomTiles = branch.tiles.length - 0.5;
  const hasCall = branch.tiles.some((trackTile) => {
    const station = layout.stationByKey.get(tileKey(trackTile.tile));
    return station !== undefined && !skippedStationIds.includes(station.id);
  });
  return hasCall && trainLength < roomTiles - 1e-6;
}
