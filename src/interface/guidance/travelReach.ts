// How far carts and walkers get, as the guidance judges sites: "in the
// depot's cart reach", "beyond every hub's reach", "a short walk from the
// farm". Times come from the simulation's own travel search over the land
// as it is now, kept a few seconds inside the limit so a building put there
// is still served after a small change to the ground. A site with nothing
// on it yet is judged through its doors, as the travel grid will treat the
// building once it stands (see the simulation's doorReach). Sites can also
// be judged on the ground as planned, with the home loop down (see
// plannedGround). Searches are
// remembered for the current state and tick, as one look at the island
// asks the same questions many times.

import type { GameData, TravelPace } from '../../game-data';
import { secondsThroughDoors, tileAt, travelGridOf, travelReachFrom, withPlaceAt, type GameState, type TileCoordinate, type TravelGrid, type TravelReach } from '../../simulation';
import { plannedGridOf } from './plannedGround';

/** The land as it is now, or as it will be once the planned home loop is down. */
export type Ground = 'asItIs' | 'asPlanned';

/** Seconds kept in hand inside a range, for the last step into a building and small changes to the ground. */
const marginSeconds = 3;

interface RememberedReaches {
  readonly tick: number;
  readonly reaches: Map<string, TravelReach>;
  readonly grids: Map<string, TravelGrid>;
}

const reachesByState = new WeakMap<GameState, RememberedReaches>();

/** True if carts from a hub on `hubTile` would reach a building on `tile`, with seconds in hand. */
export function isInCartReach(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate, ground: Ground = 'asItIs'): boolean {
  const seconds = cartSeconds(state, data, hubTile, tile, 0, ground);
  return seconds !== null && seconds + marginSeconds <= data.roads.carts.rangeSeconds;
}

/** True if carts from the hub would reach a building on `tile` at all, with no seconds in hand. */
export function isWithinCartRange(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate): boolean {
  return cartSeconds(state, data, hubTile, tile, 0) !== null;
}

/** True if carts from the hub could get to a building on `tile` at all, however long it takes: a long haul would serve it. */
export function isReachableByCart(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate): boolean {
  const unbounded = Number.POSITIVE_INFINITY;
  const seconds = secondsWithin(state, data, 'cartUnbounded', data.roads.carts.pace, unbounded, hubTile, tile);
  // With no range, "no way in" comes back as an endless trip rather than null.
  return seconds !== null && Number.isFinite(seconds);
}

/** True if carts from the hub would not reach `tile`, even with the land a little changed. */
export function isBeyondCartReach(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate): boolean {
  return cartSeconds(state, data, hubTile, tile, marginSeconds) === null;
}

/**
 * True if carts from the hub reach `tile` only thanks to roads: over the
 * same ground at their off-road pace everywhere, the trip is beyond range.
 */
export function isInCartReachOnlyByRoad(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate): boolean {
  const pace = data.roads.carts.pace;
  const offRoadEverywhere: TravelPace = { ...pace, onRoadTilesPerSecond: pace.offRoadTilesPerSecond };
  const range = data.roads.carts.rangeSeconds;
  const withRoads = secondsWithin(state, data, `cart${range}`, pace, range, hubTile, tile);
  return withRoads !== null && secondsWithin(state, data, `roadlessCart${range}`, offRoadEverywhere, range, hubTile, tile) === null;
}

/** Seconds a walker takes between the tiles, within the walking range and with seconds in hand; null beyond it. */
export function shortWalkSeconds(state: GameState, data: GameData, from: TileCoordinate, to: TileCoordinate, ground: Ground = 'asItIs'): number | null {
  const range = data.roads.walkingRangeSeconds - marginSeconds;
  return secondsWithin(state, data, 'walk', data.roads.walkingPace, range, from, to, ground);
}

function cartSeconds(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate, extraSeconds: number, ground: Ground = 'asItIs'): number | null {
  const range = data.roads.carts.rangeSeconds + extraSeconds;
  return secondsWithin(state, data, `cart${range}`, data.roads.carts.pace, range, hubTile, tile, ground);
}

function secondsWithin(
  state: GameState,
  data: GameData,
  kind: string,
  pace: TravelPace,
  rangeSeconds: number,
  from: TileCoordinate,
  to: TileCoordinate,
  ground: Ground = 'asItIs',
): number | null {
  const islandId = tileAt(state.map, from)?.islandId ?? null;
  if (islandId === null || tileAt(state.map, to)?.islandId !== islandId) {
    return null;
  }
  const remembered = rememberedFor(state);
  const gridKey = `${ground}/${islandId}`;
  let grid = remembered.grids.get(gridKey);
  if (grid === undefined) {
    grid = ground === 'asPlanned' ? plannedGridOf(state, data, islandId) : travelGridOf(state, data, islandId);
    remembered.grids.set(gridKey, grid);
  }
  const key = `${ground}/${kind}/${from.column},${from.row}`;
  let reach = remembered.reaches.get(key);
  if (reach === undefined) {
    reach = travelReachFrom(withPlaceAt(grid, from), from, pace, rangeSeconds);
    remembered.reaches.set(key, reach);
  }
  return secondsThroughDoors(state.map, grid, reach, pace, to, rangeSeconds);
}

function rememberedFor(state: GameState): RememberedReaches {
  const known = reachesByState.get(state);
  if (known !== undefined && known.tick === state.tick) {
    return known;
  }
  const fresh = { tick: state.tick, reaches: new Map<string, TravelReach>(), grids: new Map<string, TravelGrid>() };
  reachesByState.set(state, fresh);
  return fresh;
}
