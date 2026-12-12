// Tiles the guidance keeps free of the buildings it suggests, so the track it
// will suggest later still has a way through: the planned loop until it is
// closed, the ground beside every station (planned or standing) so carts can
// still reach a platform, and the planned branch until one is laid. Roads
// are kept off the planned station tiles, the ends of the first stretch and
// the branch, and may cross the planned loop only squarely, as a level
// crossing. Worked out once per state and tick.

import type { GameData } from '../../game-data';
import { allNeighboursOf, roadGroundOf, type GameState, type TileCoordinate } from '../../simulation';
import { branchPlanFor, type BranchPlan } from './branchPlan';
import { tileKeyOf } from './buildingSites';
import { homeLoopPlanOf } from './homeLoopPlan';
import { buildingsOfKind, homeIslandId, railwayOn } from './islandFacts';

interface KeptClear {
  readonly tick: number;
  readonly keys: ReadonlySet<string>;
  /** Tiles no suggested road may use. */
  readonly roadFence: ReadonlySet<string>;
  /** The planned loop in order, while it is not closed. */
  readonly loopTiles: readonly TileCoordinate[];
  readonly branch: BranchPlan | null;
}

const keptClearByState = new WeakMap<GameState, KeptClear>();

export function keptClearTileKeys(state: GameState, data: GameData): ReadonlySet<string> {
  return keptClearFor(state, data).keys;
}

/** The ground for road searches with the planned stations and branch fenced off. */
export function roadGroundKeepingClear(state: GameState, data: GameData): ReturnType<typeof roadGroundOf> {
  const ground = roadGroundOf(state);
  return { ...ground, reservedTileKeys: new Set([...(ground.reservedTileKeys ?? []), ...keptClearFor(state, data).roadFence]) };
}

/**
 * True when the road keeps off the planned stations and branch (even where
 * track is down already, as no level crossing may go there) and crosses the planned loop only
 * squarely, one tile at a time, the way a level crossing must: running along
 * it, or across it on a bend, would leave the loop no way through.
 */
export function isRoadKeepingClear(state: GameState, data: GameData, roadTiles: readonly TileCoordinate[]): boolean {
  const { loopTiles, roadFence } = keptClearFor(state, data);
  if (roadTiles.some((tile) => roadFence.has(tileKeyOf(tile)))) {
    return false;
  }
  const loopIndexByKey = new Map(loopTiles.map((tile, index) => [tileKeyOf(tile), index]));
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
    return (loopRunsAcrossColumns && roadRunsDownRows) || (loopRunsDownRows && roadRunsAcrossColumns);
  });
}

/** The branch the guidance has in mind, once the loop is closed and while no branch or home harbour exists. */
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
    railway !== null && railway.mainLine.isLoop && Object.keys(railway.branches).length === 0 && buildingsOfKind(state, homeIslandId, 'harbour').length === 0;
  const branch = wantsBranch ? branchPlanFor(state, data, railway, loopKeys) : null;
  const keys = new Set([...loopKeys, ...(branch?.drag ?? []).map(tileKeyOf), ...besideStations(state, data).map(tileKeyOf)]);
  const plannedStations = plannedStationTiles(state, data).map(tileKeyOf);
  const roadFence = new Set([...(branch?.drag ?? []).map(tileKeyOf), ...plannedStations, ...firstStretchEnds(state, data).map(tileKeyOf)]);
  const fresh = { tick: state.tick, keys, roadFence, loopTiles, branch };
  keptClearByState.set(state, fresh);
  return fresh;
}

/** The planned loop's tiles while it is not closed; empty once it is, or where no loop was found. */
export function plannedLoopTiles(state: GameState, data: GameData): readonly TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  return plan === null || railwayOn(state, homeIslandId)?.mainLine.isLoop === true ? [] : plan.tiles;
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

/** Until the first stretch is down its ends must stay free of roads: a line may not end on a level crossing. */
function firstStretchEnds(state: GameState, data: GameData): TileCoordinate[] {
  const stretch = homeLoopPlanOf(state, data)?.firstStretch ?? [];
  const hasTrack = (railwayOn(state, homeIslandId)?.mainLine.tiles.length ?? 0) > 0;
  const ends = [stretch[0], stretch[stretch.length - 1]].filter((tile): tile is TileCoordinate => tile !== undefined);
  return hasTrack ? [] : ends;
}

/** Where the home loop plan means to put its two stations. */
export function plannedStationTiles(state: GameState, data: GameData): TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  return plan === null ? [] : [plan.depotStationTile, plan.distantStationTile];
}
