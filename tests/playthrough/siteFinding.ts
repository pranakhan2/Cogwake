// How the scripted player judges distances by eye and picks building sites:
// "inside the depot's reach", "a short walk from the farm", "the nearest
// forest". These are the player's rules of thumb, not the simulation's rules,
// so they err on the safe side (a short walk is kept well inside walking range).

import { gameData, type BuildingKind } from '../../src/game-data';
import { type Building, chebyshevDistanceTiles, type TileCoordinate } from '../../src/simulation';

/** True if a station, depot or harbour on `server` would serve a building on `tile`. */
export function isInsideReachOf(server: Building | TileCoordinate, tile: TileCoordinate, serverKind?: BuildingKind): boolean {
  const kind = 'kind' in server ? server.kind : serverKind;
  const radius = kind === undefined ? null : gameData.buildings[kind].catchmentRadiusTiles;
  return radius !== null && chebyshevDistanceTiles(tileOf(server), tile) <= radius;
}

/**
 * Comfortably within walking range: the straight-line walk with diagonal
 * steps, plus a tile to spare for going round a corner of coast.
 */
export function isShortWalk(from: Building | TileCoordinate, to: Building | TileCoordinate): boolean {
  return walkingEstimateTiles(tileOf(from), tileOf(to)) + 1 <= gameData.workers.walkingRangeTiles;
}

export function walkingEstimateTiles(from: TileCoordinate, to: TileCoordinate): number {
  const across = Math.abs(from.column - to.column);
  const down = Math.abs(from.row - to.row);
  return Math.max(across, down) + (Math.SQRT2 - 1) * Math.min(across, down);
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

export function nearestTo(tiles: readonly TileCoordinate[], target: Building | TileCoordinate): TileCoordinate | null {
  return nearestFirst(tiles, target)[0] ?? null;
}

/** True if any of the tiles lies on or next to `tile`. */
export function isOnOrNextToAny(tile: TileCoordinate, tiles: readonly TileCoordinate[]): boolean {
  return tiles.some((other) => chebyshevDistanceTiles(tile, other) <= 1);
}

export function tileOf(place: Building | TileCoordinate): TileCoordinate {
  return 'tile' in place ? place.tile : place;
}
