// Looking up tiles and their neighbours on the tile map.

import type { IslandId } from '../entityIds';
import type { MapDimensions, Tile, TileCoordinate, TileMap } from './worldState';

/** The four tiles sharing an edge with a tile: north, east, south, west. */
const edgeNeighbourOffsets: readonly TileCoordinate[] = [
  { column: 0, row: -1 },
  { column: 1, row: 0 },
  { column: 0, row: 1 },
  { column: -1, row: 0 },
];

/** The four edge neighbours plus the four corner neighbours. */
const allNeighbourOffsets: readonly TileCoordinate[] = [
  ...edgeNeighbourOffsets,
  { column: 1, row: -1 },
  { column: 1, row: 1 },
  { column: -1, row: 1 },
  { column: -1, row: -1 },
];

export function isInsideMap(map: MapDimensions, coordinate: TileCoordinate): boolean {
  return (
    Number.isInteger(coordinate.column) &&
    Number.isInteger(coordinate.row) &&
    coordinate.column >= 0 &&
    coordinate.row >= 0 &&
    coordinate.column < map.widthTiles &&
    coordinate.row < map.heightTiles
  );
}

/** The tile at a coordinate, or null if the coordinate lies off the map. */
export function tileAt(map: TileMap, coordinate: TileCoordinate): Tile | null {
  if (!isInsideMap(map, coordinate)) {
    return null;
  }
  return map.tiles[coordinate.row * map.widthTiles + coordinate.column] ?? null;
}

function neighboursAt(
  map: MapDimensions,
  coordinate: TileCoordinate,
  offsets: readonly TileCoordinate[],
): TileCoordinate[] {
  // A plain loop: this runs for every tile of the map many times over while a world is generated.
  const neighbours: TileCoordinate[] = [];
  for (const offset of offsets) {
    const neighbour = { column: coordinate.column + offset.column, row: coordinate.row + offset.row };
    if (isInsideMap(map, neighbour)) {
      neighbours.push(neighbour);
    }
  }
  return neighbours;
}

/** Neighbours sharing an edge (north, east, south, west) that lie on the map. */
export function edgeNeighboursOf(map: MapDimensions, coordinate: TileCoordinate): TileCoordinate[] {
  return neighboursAt(map, coordinate, edgeNeighbourOffsets);
}

/** All eight surrounding tiles that lie on the map. */
export function allNeighboursOf(map: MapDimensions, coordinate: TileCoordinate): TileCoordinate[] {
  return neighboursAt(map, coordinate, allNeighbourOffsets);
}

/**
 * Distance counting diagonal steps as one, so a radius describes a square
 * around a tile. Catchment radii use this.
 */
export function chebyshevDistanceTiles(first: TileCoordinate, second: TileCoordinate): number {
  return Math.max(Math.abs(first.column - second.column), Math.abs(first.row - second.row));
}

export function isSameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}

/** The island's tiles, row by row; coordinates are made only for the tiles returned, as most of a map is sea. */
export function tilesOfIslandOn(map: TileMap, islandId: IslandId): TileCoordinate[] {
  const coordinates: TileCoordinate[] = [];
  map.tiles.forEach((tile, index) => {
    if (tile.islandId === islandId) {
      coordinates.push({ column: index % map.widthTiles, row: Math.floor(index / map.widthTiles) });
    }
  });
  return coordinates;
}

/** Every coordinate on the map, row by row. */
export function allCoordinatesOf(map: MapDimensions): TileCoordinate[] {
  const coordinates: TileCoordinate[] = [];
  for (let row = 0; row < map.heightTiles; row += 1) {
    for (let column = 0; column < map.widthTiles; column += 1) {
      coordinates.push({ column, row });
    }
  }
  return coordinates;
}
