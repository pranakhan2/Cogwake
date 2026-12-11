// How far each tile lies from water, counted in edge steps. Land rises with
// this distance, so shores and riverbanks are low and the middle is high.

import { allCoordinatesOf, edgeNeighboursOf, tileAt } from '../world/tileMap';
import type { TileCoordinate, TileMap } from '../world/worldState';

export function isWaterTile(map: TileMap, coordinate: TileCoordinate): boolean {
  const tile = tileAt(map, coordinate);
  return tile === null || tile.terrain === 'ocean';
}

/** Steps from each tile to the nearest water tile, row-major; water itself is 0. */
export function stepsToWater(map: TileMap): number[] {
  const steps = new Array<number>(map.widthTiles * map.heightTiles).fill(Number.POSITIVE_INFINITY);
  let frontier: TileCoordinate[] = [];
  for (const coordinate of allCoordinatesOf(map)) {
    if (isWaterTile(map, coordinate)) {
      steps[indexOf(map, coordinate)] = 0;
      frontier.push(coordinate);
    }
  }
  for (let distance = 1; frontier.length > 0; distance += 1) {
    const next: TileCoordinate[] = [];
    for (const coordinate of frontier) {
      for (const neighbour of edgeNeighboursOf(map, coordinate)) {
        if ((steps[indexOf(map, neighbour)] ?? 0) > distance) {
          steps[indexOf(map, neighbour)] = distance;
          next.push(neighbour);
        }
      }
    }
    frontier = next;
  }
  return steps;
}

function indexOf(map: TileMap, coordinate: TileCoordinate): number {
  return coordinate.row * map.widthTiles + coordinate.column;
}
