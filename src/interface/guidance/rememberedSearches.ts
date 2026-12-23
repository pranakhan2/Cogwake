// Side loop searches the goal card keeps between looks. Trying a few dozen
// drags takes most of a second when none will do, and the card is worked
// out afresh every tick, so what a search found is kept until something it
// depends on changes: track, stations, buildings, roads or works.

import type { GameState } from '../../simulation';
import { homeIslandId, railwayOn } from './islandFacts';

interface RememberedSearch {
  readonly groundKey: string;
  readonly found: unknown;
}

const searchesByState = new WeakMap<GameState, Map<string, RememberedSearch>>();

/** What the search named `name` found on this ground; it runs again only once the ground has changed. */
export function rememberedWhileGroundStands<Found>(state: GameState, name: string, search: () => Found): Found {
  const searches = searchesByState.get(state) ?? new Map<string, RememberedSearch>();
  searchesByState.set(state, searches);
  const groundKey = groundKeyOf(state);
  const known = searches.get(name);
  if (known !== undefined && known.groundKey === groundKey) {
    return known.found as Found;
  }
  const found = search();
  searches.set(name, { groundKey, found });
  return found;
}

function groundKeyOf(state: GameState): string {
  const railway = railwayOn(state, homeIslandId);
  const keysOf = (record: object | undefined) => Object.keys(record ?? {}).join(',');
  return [railway?.trackRevision ?? 0, keysOf(railway?.stations), keysOf(state.buildings), Object.keys(state.roads.tilesByKey).length, keysOf(state.works), state.progression.completedMilestoneIds.length].join('|');
}
