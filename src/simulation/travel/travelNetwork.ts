// Remembered travel searches for one game: the travel grid of each island
// and every hub's cart reach, kept until roads, buildings or track change
// (see roads/cartReach), plus the same with no roads at all, which tells
// whether a road is what brings a building into a cart's reach.
//
// Not game state: everything here is worked out from the GameState and can
// be rebuilt at any moment, so it is kept beside the state (in a WeakMap
// keyed by it) rather than in it. A loaded game simply starts a fresh one,
// and the same state always gives the same answers.

import type { GameData } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import type { CartPlace } from '../roads/cartPlaces';
import { CartReachCache, networkKeyOf, type CartView, type TravelWorld } from '../roads/cartReach';
import { createEmptyRoadNetwork } from '../roads/roadState';
import type { TravelGrid } from '../roads/travelGrid';
import { fillStationWants } from './stationDemand';
import { transportPlacesOf } from './transportPlaces';

interface TravelCaches {
  readonly data: GameData;
  readonly carts: CartReachCache;
  readonly withoutRoads: CartReachCache;
}

const cachesByState = new WeakMap<GameState, TravelCaches>();

function cachesFor(state: GameState, data: GameData): TravelCaches {
  const known = cachesByState.get(state);
  if (known !== undefined && known.data === data) {
    return known;
  }
  const caches = { data, carts: new CartReachCache(data.roads), withoutRoads: new CartReachCache(data.roads) };
  cachesByState.set(state, caches);
  return caches;
}

export function travelWorldOf(state: GameState): TravelWorld {
  return { map: state.map, heights: state.heights, roads: state.roads, railways: state.railways };
}

/**
 * The world as carts see it right now, with every place's wants filled in
 * (stations' included). Make a new one after anything is built, removed or
 * changed; grids and reaches are only searched again when needed.
 */
export function cartViewOf(state: GameState, data: GameData): CartView {
  const view = cachesFor(state, data).carts.view(travelWorldOf(state), transportPlacesOf(state, data));
  fillStationWants(state, data, view);
  return view;
}

/** The same places, on the same land, as if no road had been built. */
export function roadlessViewOf(state: GameState, data: GameData, places: readonly CartPlace[]): CartView {
  const world: TravelWorld = { ...travelWorldOf(state), roads: roadlessNetwork };
  return cachesFor(state, data).withoutRoads.view(world, places);
}

const roadlessNetwork = createEmptyRoadNetwork();

/** The island's travel grid as walkers and carts see it now (pace-independent). */
export function travelGridOf(state: GameState, data: GameData, islandId: IslandId, places: readonly CartPlace[] = transportPlacesOf(state, data)): TravelGrid {
  const world = travelWorldOf(state);
  return cachesFor(state, data).carts.entryFor(world, islandId, networkKeyOf(world, places, islandId)).grid;
}
