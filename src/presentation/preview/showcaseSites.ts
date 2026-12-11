// Development only. Finds sensible places in a generated world for the
// showcase: tiles a given building may stand on, and land or water paths
// between tiles, so the hand-made showcase state looks like a real game.

import type { BuildingKind, GameData } from '../../game-data';
import type { GameState, IslandId, TileCoordinate } from '../../simulation';
import { allNeighboursOf, allTrackTiles, edgeNeighboursOf, tileAt } from '../../simulation';

/** The free tile nearest `near` on `islandId` where a building of `kind` could stand. */
export function findSite(
  state: GameState,
  data: GameData,
  kind: BuildingKind,
  islandId: IslandId,
  near: TileCoordinate,
  minimumDistanceTiles = 0,
): TileCoordinate {
  const definition = data.buildings[kind];
  let best: TileCoordinate | null = null;
  let bestDistance = Infinity;
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      const coordinate = { column, row };
      const tile = tileAt(state.map, coordinate);
      const distance = Math.hypot(column - near.column, row - near.row);
      if (tile === null || tile.islandId !== islandId || tile.buildingId !== null || distance < minimumDistanceTiles) {
        continue;
      }
      if (!definition.allowedTerrain.includes(tile.terrain) || isTileUnderTrack(state, coordinate)) {
        continue;
      }
      const nearby = [coordinate, ...allNeighboursOf(state.map, coordinate)].map((neighbour) => tileAt(state.map, neighbour)?.terrain);
      if (definition.mustBeOnOrNextTo !== null && !nearby.includes(definition.mustBeOnOrNextTo)) {
        continue;
      }
      const edgeTerrain = edgeNeighboursOf(state.map, coordinate).map((neighbour) => tileAt(state.map, neighbour)?.terrain);
      if (definition.mustTouchOcean && !edgeTerrain.includes('ocean')) {
        continue;
      }
      if (distance < bestDistance) {
        best = coordinate;
        bestDistance = distance;
      }
    }
  }
  if (best === null) {
    throw new Error(`The showcase found no site for a ${kind}`);
  }
  return best;
}

/**
 * The shortest path of edge steps from `from` to `to` over tiles that
 * `canPass` allows (the end tiles are always allowed), or null if none.
 */
export function findEdgePath(
  state: GameState,
  from: TileCoordinate,
  to: TileCoordinate,
  canPass: (coordinate: TileCoordinate) => boolean,
): TileCoordinate[] | null {
  const key = (coordinate: TileCoordinate) => coordinate.row * state.map.widthTiles + coordinate.column;
  const cameFrom = new Map<number, TileCoordinate | null>([[key(from), null]]);
  const queue: TileCoordinate[] = [from];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) {
      break;
    }
    if (current.column === to.column && current.row === to.row) {
      return walkBack(cameFrom, current, key);
    }
    for (const neighbour of edgeNeighboursOf(state.map, current)) {
      const isEnd = neighbour.column === to.column && neighbour.row === to.row;
      if (!cameFrom.has(key(neighbour)) && (isEnd || canPass(neighbour))) {
        cameFrom.set(key(neighbour), current);
        queue.push(neighbour);
      }
    }
  }
  return null;
}

function walkBack(
  cameFrom: Map<number, TileCoordinate | null>,
  end: TileCoordinate,
  key: (coordinate: TileCoordinate) => number,
): TileCoordinate[] {
  const path: TileCoordinate[] = [];
  for (let step: TileCoordinate | null | undefined = end; step !== null && step !== undefined; step = cameFrom.get(key(step))) {
    path.unshift(step);
  }
  return path;
}

/** An ocean tile sharing an edge with the given land tile, for a ship to dock beside. */
export function oceanBeside(state: GameState, coordinate: TileCoordinate): TileCoordinate {
  const ocean = edgeNeighboursOf(state.map, coordinate).find((neighbour) => tileAt(state.map, neighbour)?.terrain === 'ocean');
  if (ocean === undefined) {
    throw new Error('The showcase harbour has no ocean beside it');
  }
  return ocean;
}

export function isFreeLand(state: GameState, coordinate: TileCoordinate): boolean {
  const tile = tileAt(state.map, coordinate);
  return tile !== null && tile.terrain !== 'ocean' && tile.buildingId === null;
}

export function isOcean(state: GameState, coordinate: TileCoordinate): boolean {
  return tileAt(state.map, coordinate)?.terrain === 'ocean';
}

/** True if any island's railway runs across the tile. */
function isTileUnderTrack(state: GameState, tile: TileCoordinate): boolean {
  return Object.values(state.railways).some((railway) =>
    allTrackTiles(railway).some((trackTile) => trackTile.tile.column === tile.column && trackTile.tile.row === tile.row),
  );
}
