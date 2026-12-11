// Land pieces: the separate stretches of land an island is made of, joined
// across tile edges. A river cuts an island in two on purpose, but where it
// runs near the coast it can also cut off a scrap of a few tiles that nothing
// could ever use. World generation returns every piece smaller than
// smallestLandPieceTiles to the sea; grass along the new water becomes shore,
// as it does along a waterway's banks.

import type { IslandId } from '../entityIds';
import { allNeighboursOf, edgeNeighboursOf, tileAt } from './tileMap';
import type { Tile, TileCoordinate, TileMap } from './worldState';

/** The edge-joined pieces of the island's land, largest first. */
export function landPiecesOf(map: TileMap, islandId: IslandId): TileCoordinate[][] {
  const seen = new Set<number>();
  const pieces: TileCoordinate[][] = [];
  map.tiles.forEach((tile, index) => {
    if (seen.has(index) || !isIslandLand(tile, islandId)) {
      return;
    }
    const piece: TileCoordinate[] = [];
    const queue: TileCoordinate[] = [{ column: index % map.widthTiles, row: Math.floor(index / map.widthTiles) }];
    seen.add(index);
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      piece.push(next);
      for (const neighbour of edgeNeighboursOf(map, next)) {
        const neighbourIndex = neighbour.row * map.widthTiles + neighbour.column;
        if (!seen.has(neighbourIndex) && isIslandLand(tileAt(map, neighbour), islandId)) {
          seen.add(neighbourIndex);
          queue.push(neighbour);
        }
      }
    }
    pieces.push(piece);
  });
  return pieces.sort((first, second) => second.length - first.length);
}

/** A copy of the map with every piece of land smaller than `smallestPieceTiles` turned to sea. */
export function withoutLandScraps(map: TileMap, islandIds: readonly IslandId[], smallestPieceTiles: number): TileMap {
  const tiles: Tile[] = map.tiles.map((tile) => ({ ...tile }));
  const result: TileMap = { widthTiles: map.widthTiles, heightTiles: map.heightTiles, tiles };
  for (const islandId of islandIds) {
    const [largest, ...others] = landPiecesOf(map, islandId);
    const scraps = others.filter((piece) => piece.length < smallestPieceTiles && largest !== undefined);
    for (const scrap of scraps) {
      returnToSea(result, scrap);
    }
  }
  return result;
}

function returnToSea(map: TileMap, scrap: readonly TileCoordinate[]): void {
  for (const coordinate of scrap) {
    map.tiles[coordinate.row * map.widthTiles + coordinate.column] = { terrain: 'ocean', islandId: null, buildingId: null };
  }
  for (const coordinate of scrap) {
    for (const bank of allNeighboursOf(map, coordinate)) {
      const tile = tileAt(map, bank);
      if (tile !== null && tile.terrain === 'grass') {
        map.tiles[bank.row * map.widthTiles + bank.column] = { ...tile, terrain: 'shore' };
      }
    }
  }
}

function isIslandLand(tile: Tile | null | undefined, islandId: IslandId): boolean {
  return tile !== null && tile !== undefined && tile.islandId === islandId && tile.terrain !== 'ocean';
}
