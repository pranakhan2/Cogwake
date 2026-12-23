// The building sites the guidance chooses among: every tile of an island
// where the simulation would let a building stand (leaving aside whether
// the island can pay yet) and that carts and walkers could get into, and
// the orderings it ranks them by.

import type { BuildingKind, GameData } from '../../game-data';
import { allNeighboursOf, everyTrackTile, edgeNeighboursOf, groundHarvestedBy, landInReachOfSite, placementRulesFor, tileAt, tilesOfIslandOn, type GameState, type IslandId, type TileCoordinate, type TileMap } from '../../simulation';

export function acceptableSites(state: GameState, data: GameData, kind: BuildingKind, islandId: IslandId): TileCoordinate[] {
  const trackKeys = trackTileKeysOn(state, islandId);
  const refusalOf = placementRulesFor(state, data, kind);
  return tilesOfIsland(state, islandId).filter((tile) => {
    const refusal = refusalOf(tile);
    return (refusal === null || refusal.reason === 'cannotAfford') && hasAnOpenSide(state, trackKeys, tile);
  });
}

/**
 * Carts and walkers get into a building only across an edge from open land
 * that is not track, so a site walled in by buildings, track and sea would
 * stand cut off from everyone.
 */
function hasAnOpenSide(state: GameState, trackKeys: ReadonlySet<string>, site: TileCoordinate): boolean {
  const islandId = tileAt(state.map, site)?.islandId ?? null;
  return edgeNeighboursOf(state.map, site).some((neighbour) => {
    const tile = tileAt(state.map, neighbour);
    return tile !== null && tile.islandId === islandId && tile.buildingId === null && !trackKeys.has(tileKeyOf(neighbour));
  });
}

function trackTileKeysOn(state: GameState, islandId: IslandId): Set<string> {
  const railway = state.railways[islandId];
  return new Set(railway === undefined ? [] : everyTrackTile(railway).map((trackTile) => tileKeyOf(trackTile.tile)));
}

const islandTilesByMap = new WeakMap<TileMap, Map<IslandId, readonly TileCoordinate[]>>();

/** The island's tiles in map order, listed once for each map: no tile ever changes island. */
export function tilesOfIsland(state: GameState, islandId: IslandId): readonly TileCoordinate[] {
  const listed = islandTilesByMap.get(state.map) ?? new Map<IslandId, readonly TileCoordinate[]>();
  islandTilesByMap.set(state.map, listed);
  const tiles = listed.get(islandId) ?? tilesOfIslandOn(state.map, islandId);
  listed.set(islandId, tiles);
  return tiles;
}

export function nearestFirst(sites: readonly TileCoordinate[], target: TileCoordinate): TileCoordinate[] {
  const distance = (site: TileCoordinate) => Math.hypot(site.column - target.column, site.row - target.row);
  return [...sites].sort((first, second) => distance(first) - distance(second));
}

/**
 * Keeps the order, but moves sites hemmed in by buildings to the back: a
 * building boxed in by others blocks the carts and walkers that go round it.
 */
export function roomiestFirst(state: GameState, sites: readonly TileCoordinate[]): TileCoordinate[] {
  const mostNeighbouringBuildingsForRoom = 1;
  const isCrowded = (site: TileCoordinate) =>
    allNeighboursOf(state.map, site).filter((neighbour) => (tileAt(state.map, neighbour)?.buildingId ?? null) !== null).length >
    mostNeighbouringBuildingsForRoom;
  return [...sites.filter((site) => !isCrowded(site)), ...sites.filter(isCrowded)];
}

/**
 * Keeps the order, but moves sites where a producer would find little land
 * to work (see soundSiteTilesOfGround) to the back, so a quarry is not
 * suggested beside a lone rock it would strip in minutes.
 */
export function soundLandFirst(state: GameState, data: GameData, kind: BuildingKind, islandId: IslandId, sites: readonly TileCoordinate[]): TileCoordinate[] {
  const isSound = (site: TileCoordinate) => hasSoundLand(state, data, kind, islandId, site);
  return [...sites.filter(isSound), ...sites.filter((site) => !isSound(site))];
}

/**
 * Whether a producer of the kind on the site would find at least one batch
 * on the land in its reach: one with less would stand idle from the start.
 * Always true for a building that harvests nothing.
 */
export function hasLandToWork(state: GameState, data: GameData, kind: BuildingKind, islandId: IslandId, site: TileCoordinate): boolean {
  const ground = groundHarvestedBy(data, kind);
  if (ground === null) {
    return true;
  }
  const batch = data.buildings[kind].production?.outputs[ground.good] ?? 0;
  return (landInReachOfSite(state, data, kind, site, islandId) ?? 0) >= batch;
}

/** Whether a producer of the kind on the site would find land enough to work; always true for a building that harvests nothing. */
export function hasSoundLand(state: GameState, data: GameData, kind: BuildingKind, islandId: IslandId, site: TileCoordinate): boolean {
  const ground = groundHarvestedBy(data, kind);
  if (ground === null) {
    return true;
  }
  const enough = ground.fullAmountPerTile * data.naturalResources.soundSiteTilesOfGround;
  return (landInReachOfSite(state, data, kind, site, islandId) ?? 0) >= enough;
}

export function tileKeyOf(tile: TileCoordinate): string {
  return `${tile.column},${tile.row}`;
}

export function sameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}
