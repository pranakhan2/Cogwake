// Tiles the guidance keeps free of the buildings it suggests, so the track it
// will suggest later still has a way through: the planned loop until it is
// laid, the ground beside every station (planned or standing) so carts can
// still reach a platform, and the planned side loop until Reach farther. Roads
// are kept off the planned station tiles and the side loop, and may cross
// the planned loop only squarely, as a level crossing. Worked out once per
// state and tick.

import type { GameData } from '../../game-data';
import { allNeighboursOf, everyTrackTile, roadGroundOf, type GameState, type TileCoordinate } from '../../simulation';
import { branchPlanFor, type BranchPlan } from './branchPlan';
import { tileKeyOf } from './buildingSites';
import { homeLoopPlanOf } from './homeLoopPlan';
import { buildingsOfKind, homeIslandId, railwayOn } from './islandFacts';
import { rememberedWhileGroundStands } from './rememberedSearches';

interface KeptClear {
  readonly tick: number;
  readonly keys: ReadonlySet<string>;
  /** Tiles no suggested road may use. */
  readonly roadFence: ReadonlySet<string>;
  /** The planned loop in order, while it is not laid. */
  readonly loopTiles: readonly TileCoordinate[];
  readonly branch: BranchPlan | null;
}

const keptClearByState = new WeakMap<GameState, KeptClear>();

export function keptClearTileKeys(state: GameState, data: GameData): ReadonlySet<string> {
  return keptClearFor(state, data).keys;
}

/** The ground for road searches with the planned stations and side loop fenced off. */
export function roadGroundKeepingClear(state: GameState, data: GameData): ReturnType<typeof roadGroundOf> {
  const ground = roadGroundOf(state);
  return { ...ground, reservedTileKeys: new Set([...(ground.reservedTileKeys ?? []), ...keptClearFor(state, data).roadFence]) };
}

/**
 * True when the road keeps off the planned stations and side loop (even where
 * track is down already, as no level crossing may go there) and crosses the planned loop only
 * squarely, one tile at a time and with no road beside the crossing, the way
 * a level crossing must: running along it, across it on a bend, or beside
 * another road would leave the loop no way through.
 */
export function isRoadKeepingClear(state: GameState, data: GameData, roadTiles: readonly TileCoordinate[]): boolean {
  const { loopTiles, roadFence } = keptClearFor(state, data);
  if (roadTiles.some((tile) => roadFence.has(tileKeyOf(tile)))) {
    return false;
  }
  const loopIndexByKey = new Map(loopTiles.map((tile, index) => [tileKeyOf(tile), index]));
  // Roads still being laid count too: they will stand beside the crossing soon enough.
  const roadsBeingLaid = Object.values(state.works).filter((works) => works.kind === 'road').flatMap((works) => works.remainingSteps.flatMap((step) => step.tiles));
  const newRoadKeys = new Set([...roadTiles, ...roadsBeingLaid].map(tileKeyOf));
  return roadTiles.every((tile, index) => {
    const loopIndex = loopIndexByKey.get(tileKeyOf(tile));
    if (loopIndex === undefined) {
      return true;
    }
    const before = roadTiles[index - 1];
    const after = roadTiles[index + 1];
    const loopBefore = loopTiles[(loopIndex - 1 + loopTiles.length) % loopTiles.length];
    const loopAfter = loopTiles[(loopIndex + 1) % loopTiles.length];
    if (before === undefined || after === undefined || loopBefore === undefined || loopAfter === undefined) {
      return false;
    }
    const loopRunsAcrossColumns = loopBefore.row === loopAfter.row;
    const loopRunsDownRows = loopBefore.column === loopAfter.column;
    const roadRunsDownRows = before.column === tile.column && after.column === tile.column;
    const roadRunsAcrossColumns = before.row === tile.row && after.row === tile.row;
    // A road beside the crossing, along the loop, would bend the crossing road's shape.
    const besideAlongTheLoop = loopRunsAcrossColumns
      ? [{ column: tile.column - 1, row: tile.row }, { column: tile.column + 1, row: tile.row }]
      : [{ column: tile.column, row: tile.row - 1 }, { column: tile.column, row: tile.row + 1 }];
    const hasRoadBeside = besideAlongTheLoop.some((beside) => state.roads.tilesByKey[tileKeyOf(beside)] !== undefined || newRoadKeys.has(tileKeyOf(beside)));
    return !hasRoadBeside && ((loopRunsAcrossColumns && roadRunsDownRows) || (loopRunsDownRows && roadRunsAcrossColumns));
  });
}

/** The side loop the guidance has in mind, once the first loop is in service and until Reach farther is reached (while no home harbour exists). */
export function plannedBranch(state: GameState, data: GameData): BranchPlan | null {
  return keptClearFor(state, data).branch;
}

function keptClearFor(state: GameState, data: GameData): KeptClear {
  const known = keptClearByState.get(state);
  if (known !== undefined && known.tick === state.tick) {
    return known;
  }
  const loopTiles = plannedLoopTiles(state, data);
  const loopKeys = new Set(loopTiles.map(tileKeyOf));
  const railway = railwayOn(state, homeIslandId);
  const wantsBranch =
    railway !== null &&
    Object.keys(railway.track).length > 0 &&
    Object.keys(railway.stretchesBeingBuilt).length === 0 &&
    Object.keys(railway.dormantTrack).length === 0 &&
    !state.progression.completedMilestoneIds.includes('reachFarther') &&
    buildingsOfKind(state, homeIslandId, 'harbour').length === 0;
  const branch = wantsBranch ? rememberedWhileGroundStands(state, 'branchToTheShore', () => branchPlanFor(state, data, railway, loopKeys)) : null;
  const branchKeys = (branch?.line.newTiles ?? []).map((trackTile) => tileKeyOf(trackTile.tile));
  const keys = new Set([...loopKeys, ...branchKeys, ...besideStations(state, data).map(tileKeyOf)]);
  const roadFence = new Set([...branchKeys, ...plannedStationTiles(state, data).map(tileKeyOf)]);
  const fresh = { tick: state.tick, keys, roadFence, loopTiles, branch };
  keptClearByState.set(state, fresh);
  return fresh;
}

/** The planned loop's tiles while the island has no track; empty once any is laid, or where no loop was found. */
export function plannedLoopTiles(state: GameState, data: GameData): readonly TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  return plan === null || everyTrackTileOn(state).length > 0 ? [] : plan.tiles;
}

/**
 * Ground round the stations stays free of buildings: carts only reach a
 * platform from open ground beside it, so a building on each side would cut
 * the station off.
 */
function besideStations(state: GameState, data: GameData): TileCoordinate[] {
  const standing = Object.values(state.railways).flatMap((railway) => Object.values(railway.stations).map((station) => station.tile));
  return [...plannedStationTiles(state, data), ...standing].flatMap((tile) => allNeighboursOf(state.map, tile));
}

/**
 * Where the home loop plan means to put its two stations. Once the player
 * has track, which may run nowhere near the plan, only the tiles it passes.
 */
export function plannedStationTiles(state: GameState, data: GameData): TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  if (plan === null) {
    return [];
  }
  const trackKeys = new Set(everyTrackTileOn(state).map(tileKeyOf));
  return [plan.depotStationTile, plan.distantStationTile].filter((tile) => trackKeys.size === 0 || trackKeys.has(tileKeyOf(tile)));
}

/** The home island's track, in service or dormant. */
function everyTrackTileOn(state: GameState): TileCoordinate[] {
  const railway = railwayOn(state, homeIslandId);
  return railway === null ? [] : everyTrackTile(railway).map((trackTile) => trackTile.tile);
}
