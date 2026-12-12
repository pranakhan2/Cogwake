// Leaves out sites where a building would cut something off: a cottage from
// its food or work, a producer from its hub's carts (see the simulation's
// siteCutOffs). The home loop plan's track and stations count as already
// down. Answers are remembered for the current state and tick, as one
// look at the island tests the same sites many times.

import type { GameData } from '../../game-data';
import { siteCutOffTest, tileAt, type GameState, type TileCoordinate } from '../../simulation';
import { tileKeyOf } from './buildingSites';
import { plannedLoopTiles, plannedStationTiles } from './keptClear';

/** Only the best few sites are tested: each test searches every hub's and cottage's reach again. */
const sitesTested = 8;

interface RememberedTests {
  readonly tick: number;
  readonly testsByIsland: Map<string, (tile: TileCoordinate) => boolean>;
  readonly cutsOffBySite: Map<string, boolean>;
}

const testsByState = new WeakMap<GameState, RememberedTests>();

/** The sites in the same order, the best few that would cut something off left out (all kept if every one would). */
export function withoutSitesThatCutOff(state: GameState, data: GameData, sites: readonly TileCoordinate[]): TileCoordinate[] {
  const tested = sites.slice(0, sitesTested);
  const safe = tested.filter((site) => !cutsOff(state, data, site));
  return safe.length > 0 ? [...safe, ...sites.slice(sitesTested)] : [...sites];
}

function cutsOff(state: GameState, data: GameData, site: TileCoordinate): boolean {
  const islandId = tileAt(state.map, site)?.islandId ?? null;
  if (islandId === null) {
    return false;
  }
  const remembered = rememberedFor(state);
  const key = tileKeyOf(site);
  const known = remembered.cutsOffBySite.get(key);
  if (known !== undefined) {
    return known;
  }
  let test = remembered.testsByIsland.get(islandId);
  if (test === undefined) {
    test = siteCutOffTest(state, data, islandId, plannedStationTiles(state, data), plannedLoopTiles(state, data));
    remembered.testsByIsland.set(islandId, test);
  }
  const answer = test(site);
  remembered.cutsOffBySite.set(key, answer);
  return answer;
}

function rememberedFor(state: GameState): RememberedTests {
  const known = testsByState.get(state);
  if (known !== undefined && known.tick === state.tick) {
    return known;
  }
  const fresh = { tick: state.tick, testsByIsland: new Map(), cutsOffBySite: new Map() };
  testsByState.set(state, fresh);
  return fresh;
}
