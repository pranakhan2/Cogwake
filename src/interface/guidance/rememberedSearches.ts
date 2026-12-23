// Side loop searches the goal card keeps between looks. Trying a few dozen
// drags takes longer than one drawn frame when few will do, and the card is
// worked out afresh every second, so what a search found is kept until
// something it depends on changes: track, stations, buildings, roads or works.
//
// A search stops for breath after every drag it tries, so that a look with
// little time (see searchTime) can put it down there and the next look take
// it up again. What it finds is the same either way.

import type { GameState } from '../../simulation';
import { homeIslandId, railwayOn } from './islandFacts';
import { searchingFor } from './searchTime';

/** A search that yields between tries and returns what it found. */
export type Search<Found> = Generator<void, Found, void>;

interface RememberedSearch {
  readonly groundKey: string;
  readonly search: Search<unknown>;
  /** What it found, once it has finished. */
  outcome: { readonly found: unknown } | null;
}

const searchesByState = new WeakMap<GameState, Map<string, RememberedSearch>>();

/** What the search named `name` found on this ground; it starts again only once the ground has changed. */
export function rememberedWhileGroundStands<Found>(state: GameState, name: string, begin: () => Search<Found>): Found {
  const searches = searchesByState.get(state) ?? new Map<string, RememberedSearch>();
  searchesByState.set(state, searches);
  const groundKey = groundKeyOf(state);
  const known = searches.get(name);
  const remembered: RememberedSearch = known !== undefined && known.groundKey === groundKey ? known : { groundKey, search: begin(), outcome: null };
  searches.set(name, remembered);
  while (remembered.outcome === null) {
    searchingFor(() => {
      const step = remembered.search.next();
      if (step.done === true) {
        remembered.outcome = { found: step.value };
      }
    });
  }
  return remembered.outcome.found as Found;
}

function groundKeyOf(state: GameState): string {
  const railway = railwayOn(state, homeIslandId);
  const keysOf = (record: object | undefined) => Object.keys(record ?? {}).join(',');
  return [railway?.trackRevision ?? 0, keysOf(railway?.stations), keysOf(state.buildings), Object.keys(state.roads.tilesByKey).length, keysOf(state.works), state.progression.completedMilestoneIds.length].join('|');
}
