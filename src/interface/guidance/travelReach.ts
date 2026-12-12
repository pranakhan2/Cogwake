// How far carts and walkers get, as the guidance judges sites: "in the
// depot's cart reach", "beyond every hub's reach", "a short walk from the
// farm". Times come from the simulation's own travel search over the land
// as it is now, kept a few seconds inside the limit so a building put there
// is still served after a small change to the ground. Searches are
// remembered for the current state and tick, as one look at the island
// asks the same questions many times.

import type { GameData, TravelPace } from '../../game-data';
import { secondsTo, tileAt, travelGridOf, travelReachFrom, type GameState, type TileCoordinate, type TravelReach } from '../../simulation';

/** Seconds kept in hand inside a range, for the last step into a building and small changes to the ground. */
const marginSeconds = 3;

interface RememberedReaches {
  readonly tick: number;
  readonly reaches: Map<string, TravelReach>;
}

const reachesByState = new WeakMap<GameState, RememberedReaches>();

/** True if carts from a hub on `hubTile` would reach a building on `tile`, with seconds in hand. */
export function isInCartReach(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate): boolean {
  const seconds = cartSeconds(state, data, hubTile, tile, 0);
  return seconds !== null && seconds + marginSeconds <= data.roads.carts.rangeSeconds;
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
export function shortWalkSeconds(state: GameState, data: GameData, from: TileCoordinate, to: TileCoordinate): number | null {
  const range = data.roads.walkingRangeSeconds - marginSeconds;
  return secondsWithin(state, data, 'walk', data.roads.walkingPace, range, from, to);
}

function cartSeconds(state: GameState, data: GameData, hubTile: TileCoordinate, tile: TileCoordinate, extraSeconds: number): number | null {
  const range = data.roads.carts.rangeSeconds + extraSeconds;
  return secondsWithin(state, data, `cart${range}`, data.roads.carts.pace, range, hubTile, tile);
}

function secondsWithin(
  state: GameState,
  data: GameData,
  kind: string,
  pace: TravelPace,
  rangeSeconds: number,
  from: TileCoordinate,
  to: TileCoordinate,
): number | null {
  const islandId = tileAt(state.map, from)?.islandId ?? null;
  if (islandId === null || tileAt(state.map, to)?.islandId !== islandId) {
    return null;
  }
  const remembered = rememberedFor(state);
  const key = `${kind}/${from.column},${from.row}`;
  let reach = remembered.get(key);
  if (reach === undefined) {
    reach = travelReachFrom(travelGridOf(state, data, islandId), from, pace, rangeSeconds);
    remembered.set(key, reach);
  }
  return secondsTo(reach, to);
}

function rememberedFor(state: GameState): Map<string, TravelReach> {
  const known = reachesByState.get(state);
  if (known !== undefined && known.tick === state.tick) {
    return known.reaches;
  }
  const fresh = { tick: state.tick, reaches: new Map<string, TravelReach>() };
  reachesByState.set(state, fresh);
  return fresh.reaches;
}
