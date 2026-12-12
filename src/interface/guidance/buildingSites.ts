// The building sites the guidance chooses among: every tile of an island
// where the simulation would let a building stand (leaving aside whether
// the island can pay yet), and the two orderings it ranks them by.

import type { BuildingKind, GameData } from '../../game-data';
import { allNeighboursOf, findPlacementRefusal, tileAt, type GameState, type IslandId, type TileCoordinate } from '../../simulation';

export function acceptableSites(state: GameState, data: GameData, kind: BuildingKind, islandId: IslandId): TileCoordinate[] {
  return tilesOfIsland(state, islandId).filter((tile) => {
    const refusal = findPlacementRefusal(state, data, kind, tile);
    return refusal === null || refusal.reason === 'cannotAfford';
  });
}

export function tilesOfIsland(state: GameState, islandId: IslandId): TileCoordinate[] {
  const tiles: TileCoordinate[] = [];
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      if (tileAt(state.map, { column, row })?.islandId === islandId) {
        tiles.push({ column, row });
      }
    }
  }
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

export function tileKeyOf(tile: TileCoordinate): string {
  return `${tile.column},${tile.row}`;
}

export function sameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}
