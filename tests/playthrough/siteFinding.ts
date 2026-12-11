// How the scripted player judges distances and picks building sites: "inside
// the depot's cart reach", "a short walk from the farm", "the nearest
// forest". Reach comes from the overlay the interface shows (real travel
// times over the land as it is), kept a few seconds inside the limit so a
// building that stands there is still served; the rest are rules of thumb.

import { gameData } from '../../src/game-data';
import { type Building, chebyshevDistanceTiles, type TileCoordinate } from '../../src/simulation';
import type { PlaythroughGame } from './playthroughGame';

/** Seconds kept in hand inside a range, for the last step into a building and for small changes to the ground. */
const marginSeconds = 3;

/** True if carts from the hub (a depot, harbour or station) would reach a building on `tile`. */
export function isInCartReach(game: PlaythroughGame, hub: Building | TileCoordinate, tile: TileCoordinate): boolean {
  const seconds = game.cartSeconds(tileOf(hub), tile);
  return seconds !== null && seconds + marginSeconds <= cartRangeSeconds();
}

/** True if carts from the hub would not reach a building on `tile`, even with the land a little changed. */
export function isBeyondCartReach(game: PlaythroughGame, hub: Building | TileCoordinate, tile: TileCoordinate): boolean {
  return game.cartSeconds(tileOf(hub), tile, marginSeconds) === null;
}

/** Comfortably within walking range, over the land as it is. */
export function isShortWalk(game: PlaythroughGame, from: Building | TileCoordinate, to: Building | TileCoordinate): boolean {
  const seconds = game.walkingSeconds(tileOf(from), tileOf(to));
  return seconds !== null && seconds + marginSeconds <= walkingRangeSeconds();
}

/**
 * Cottage sites for a workplace, nearest it first: a short walk from it and
 * from `food`, and not beside either (carts and walkers go round a cottage).
 * Where no site is near both, a short walk from the workplace and from any
 * storehouse or station on the island, whose stock feeds cottages around it.
 */
export function cottageSitesFor(game: PlaythroughGame, sites: readonly TileCoordinate[], workplace: Building, food: TileCoordinate): TileCoordinate[] {
  const near = (foodTiles: readonly TileCoordinate[]) =>
    sites.filter(
      (site) =>
        isShortWalk(game, site, workplace) &&
        foodTiles.some((foodTile) => isShortWalk(game, site, foodTile)) &&
        !isOnOrNextToAny(site, [workplace.tile, ...foodTiles]),
    );
  const best = near([food]);
  return nearestFirst(best.length > 0 ? best : near(foodHubTiles(game, workplace.islandId)), workplace);
}

function foodHubTiles(game: PlaythroughGame, islandId: string): TileCoordinate[] {
  const storehouses = Object.values(game.state.buildings)
    .filter((building) => building.islandId === islandId && gameData.buildings[building.kind].isStorehouse && building.construction === null)
    .map((building) => building.tile);
  const stations = Object.values(game.state.railways[islandId]?.stations ?? {}).map((station) => station.tile);
  return [...storehouses, ...stations];
}

export function straightDistanceTiles(from: Building | TileCoordinate, to: Building | TileCoordinate): number {
  const fromTile = tileOf(from);
  const toTile = tileOf(to);
  return Math.hypot(fromTile.column - toTile.column, fromTile.row - toTile.row);
}

/** The tiles sorted nearest to `target` first; equally near ones keep their order. */
export function nearestFirst(tiles: readonly TileCoordinate[], target: Building | TileCoordinate): TileCoordinate[] {
  return [...tiles].sort((first, second) => straightDistanceTiles(first, target) - straightDistanceTiles(second, target));
}

/** True if any of the tiles lies on or next to `tile`. */
export function isOnOrNextToAny(tile: TileCoordinate, tiles: readonly TileCoordinate[]): boolean {
  return tiles.some((other) => chebyshevDistanceTiles(tile, other) <= 1);
}

export function tileOf(place: Building | TileCoordinate): TileCoordinate {
  return 'tile' in place ? place.tile : place;
}

export function tileKeyOf(tile: TileCoordinate): string {
  return `${tile.column},${tile.row}`;
}

function cartRangeSeconds(): number {
  return gameData.roads.carts.rangeSeconds;
}

function walkingRangeSeconds(): number {
  return gameData.roads.walkingRangeSeconds;
}
