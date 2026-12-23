// Leaves out sites where a building would cut something off: a cottage from
// its food or work, a producer from its hub's carts (see the simulation's
// siteCutOffs). The home loop plan's track and stations count as already
// down. Answers are remembered with the island's travel grid, which stays
// the same until a building, a road or track changes, and for as long as
// everyone there keeps the same home and work.

import type { GameData } from '../../game-data';
import { siteCutOffTest, tileAt, travelGridOf, type GameState, type IslandId, type TileCoordinate, type TravelGrid } from '../../simulation';
import { tileKeyOf } from './buildingSites';
import { homesOn } from './islandFacts';
import { plannedLoopTiles, plannedStationTiles } from './keptClear';

/** Only the best few sites are tested: each test searches every hub's and cottage's reach again. */
const sitesTested = 8;

interface RememberedTests {
  readonly workKey: string;
  readonly cutsOff: (tile: TileCoordinate) => boolean;
  readonly answersBySite: Map<string, boolean>;
}

const testsByGrid = new WeakMap<TravelGrid, RememberedTests>();

/** The sites in the same order, the best few that would cut something off left out (all kept if every one would). */
export function withoutSitesThatCutOff(state: GameState, data: GameData, sites: readonly TileCoordinate[]): TileCoordinate[] {
  const tested = sites.slice(0, sitesTested);
  const [islandId] = tested.map((site) => tileAt(state.map, site)?.islandId ?? null);
  if (islandId === undefined || islandId === null) {
    return [...sites];
  }
  const tests = testsFor(state, data, islandId);
  const safe = tested.filter((site) => !cutsOff(tests, site));
  return safe.length > 0 ? [...safe, ...sites.slice(sitesTested)] : [...sites];
}

function cutsOff(tests: RememberedTests, site: TileCoordinate): boolean {
  const key = tileKeyOf(site);
  const answer = tests.answersBySite.get(key) ?? tests.cutsOff(site);
  tests.answersBySite.set(key, answer);
  return answer;
}

function testsFor(state: GameState, data: GameData, islandId: IslandId): RememberedTests {
  const grid = travelGridOf(state, data, islandId);
  const workKey = whoWorksWhere(state, islandId);
  const known = testsByGrid.get(grid);
  if (known !== undefined && known.workKey === workKey) {
    return known;
  }
  const test = siteCutOffTest(state, data, islandId, plannedStationTiles(state, data), plannedLoopTiles(state, data));
  const fresh = { workKey, cutsOff: test, answersBySite: new Map<string, boolean>() };
  testsByGrid.set(grid, fresh);
  return fresh;
}

/** Each home on the island with the places its people walk to for work. */
function whoWorksWhere(state: GameState, islandId: IslandId): string {
  return homesOn(state, islandId)
    .map((home) => [home.id, ...(home.housing?.residentWorkerIds ?? []).map((workerId) => state.workers[workerId]?.workplaceId ?? 'none')].join(','))
    .join(';');
}
