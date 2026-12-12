// Tiles the guidance keeps free of the buildings it suggests, so the track it
// will suggest later still has a way through: the planned loop until it is
// closed, the ground beside every station (planned or standing) so carts can
// still reach a platform, and the planned branch until one is laid. Worked out once per state and tick.

import type { GameData } from '../../game-data';
import { allNeighboursOf, roadGroundOf, type GameState, type TileCoordinate } from '../../simulation';
import { branchPlanFor, type BranchPlan } from './branchPlan';
import { tileKeyOf } from './buildingSites';
import { homeLoopPlanOf } from './homeLoopPlan';
import { buildingsOfKind, homeIslandId, railwayOn } from './islandFacts';

interface KeptClear {
  readonly tick: number;
  readonly keys: ReadonlySet<string>;
  readonly branch: BranchPlan | null;
}

const keptClearByState = new WeakMap<GameState, KeptClear>();

export function keptClearTileKeys(state: GameState, data: GameData): ReadonlySet<string> {
  return keptClearFor(state, data).keys;
}

/** The ground for road searches with the kept-clear tiles fenced off, so a suggested road never blocks the track to come. */
export function roadGroundKeepingClear(state: GameState, data: GameData): ReturnType<typeof roadGroundOf> {
  const ground = roadGroundOf(state);
  return { ...ground, reservedTileKeys: new Set([...(ground.reservedTileKeys ?? []), ...keptClearTileKeys(state, data)]) };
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
  const fresh = { tick: state.tick, keys, branch };
  keptClearByState.set(state, fresh);
  return fresh;
}

function plannedLoopTiles(state: GameState, data: GameData): readonly TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  return plan === null || railwayOn(state, homeIslandId)?.mainLine.isLoop === true ? [] : plan.tiles;
}

/**
 * Ground round the stations stays free of buildings: carts only reach a
 * platform from open ground beside it, so a building on each side would cut
 * the station off.
 */
function besideStations(state: GameState, data: GameData): TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  const planned = plan === null ? [] : [plan.depotStationTile, plan.distantStationTile];
  const standing = Object.values(state.railways).flatMap((railway) => Object.values(railway.stations).map((station) => station.tile));
  return [...planned, ...standing].flatMap((tile) => allNeighboursOf(state.map, tile));
}
