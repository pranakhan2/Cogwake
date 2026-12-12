// Tiles the guidance keeps free of the buildings it suggests, so the track it
// will suggest later still has a way through: the planned loop until it is
// closed, the ground beside its two planned stations, and the planned branch
// until one is laid. Worked out once per state and tick.

import type { GameData } from '../../game-data';
import { allNeighboursOf, type GameState, type TileCoordinate } from '../../simulation';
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
  const keys = new Set([...loopKeys, ...(branch?.drag ?? []).map(tileKeyOf), ...besidePlannedStations(state, data).map(tileKeyOf)]);
  const fresh = { tick: state.tick, keys, branch };
  keptClearByState.set(state, fresh);
  return fresh;
}

function plannedLoopTiles(state: GameState, data: GameData): readonly TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  return plan === null || railwayOn(state, homeIslandId)?.mainLine.isLoop === true ? [] : plan.tiles;
}

/** Ground round the planned stations stays free of buildings until the stations stand: roads may come up to the platform. */
function besidePlannedStations(state: GameState, data: GameData): TileCoordinate[] {
  const plan = homeLoopPlanOf(state, data);
  if (plan === null) {
    return [];
  }
  const stationTiles = Object.values(railwayOn(state, homeIslandId)?.stations ?? {}).map((station) => tileKeyOf(station.tile));
  return [plan.depotStationTile, plan.distantStationTile]
    .filter((tile) => !stationTiles.includes(tileKeyOf(tile)))
    .flatMap((tile) => allNeighboursOf(state.map, tile));
}
