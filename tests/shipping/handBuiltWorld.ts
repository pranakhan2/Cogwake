// Hand-drawn worlds for the sea route tests. Each character of a row is one
// tile: '~' ocean, ',' shore, '.' grass, 'f' forest, 'r' rock, 's' fertile
// soil, 'o' iron ore. Land joined across tile edges is one island: the first
// found, row by row, is the home island, the second the iron island. The
// land is flat. Also helpers for checking water paths.

import { gameData, type BuildingKind, type TerrainKind } from '../../src/game-data';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import type { Building, GameState, Island, Tile, TileCoordinate } from '../../src/simulation/GameState';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { edgeNeighboursOf } from '../../src/simulation/world/tileMap';
import { stateWithMap } from '../helpers/smallWorld';

const terrainBySymbol: Readonly<Record<string, TerrainKind>> = {
  '~': 'ocean',
  ',': 'shore',
  '.': 'grass',
  f: 'forest',
  r: 'rock',
  s: 'fertileSoil',
  o: 'ironOreDeposit',
};

const islandRolesInOrder = ['home', 'iron'] as const;

export function createHandBuiltWorld(rows: readonly string[]): GameState {
  const heightTiles = rows.length;
  const widthTiles = rows[0]?.length ?? 0;
  const terrain = rows.flatMap((row) => [...row].map((symbol) => terrainFor(symbol)));
  const islandIds = labelIslands(widthTiles, heightTiles, terrain);
  const tiles: Tile[] = terrain.map((kind, index) => ({ terrain: kind, islandId: islandIds[index] ?? null, buildingId: null }));
  const islands: Record<string, Island> = {};
  islandRolesInOrder.forEach((role) => {
    const firstIndex = islandIds.indexOf(islandIdFor(role));
    if (firstIndex >= 0) {
      const centreTile = { column: firstIndex % widthTiles, row: Math.floor(firstIndex / widthTiles) };
      islands[islandIdFor(role)] = { id: islandIdFor(role), role, name: role, centreTile, settlerArrivalProgress: 0 };
    }
  });
  return stateWithMap({ widthTiles, heightTiles, tiles }, islands);
}

/** Puts a finished building on the tile without checking placement rules or paying for it. */
export function buildAt(state: GameState, kind: BuildingKind, column: number, row: number): Building {
  return constructBuilding(state, gameData, kind, { column, row });
}

export function bendsIn(tiles: readonly TileCoordinate[]): number {
  let bends = 0;
  for (let index = 1; index < tiles.length - 1; index += 1) {
    const before = tiles[index - 1];
    const after = tiles[index + 1];
    if (before !== undefined && after !== undefined && before.column !== after.column && before.row !== after.row) {
      bends += 1;
    }
  }
  return bends;
}

export function stepsOnlyAcrossEdges(tiles: readonly TileCoordinate[]): boolean {
  return tiles.every((tile, index) => {
    const previous = tiles[index - 1];
    return previous === undefined || Math.abs(tile.column - previous.column) + Math.abs(tile.row - previous.row) === 1;
  });
}

function terrainFor(symbol: string): TerrainKind {
  const terrain = terrainBySymbol[symbol];
  if (terrain === undefined) {
    throw new Error(`Unknown map symbol "${symbol}"`);
  }
  return terrain;
}

function labelIslands(widthTiles: number, heightTiles: number, terrain: readonly TerrainKind[]): Array<string | null> {
  const labels: Array<string | null> = terrain.map(() => null);
  let islandsFound = 0;
  terrain.forEach((kind, index) => {
    if (kind === 'ocean' || labels[index] !== null) {
      return;
    }
    const role = islandRolesInOrder[islandsFound];
    if (role === undefined) {
      throw new Error('Hand-built worlds support at most two islands');
    }
    islandsFound += 1;
    const islandId = islandIdFor(role);
    const toVisit = [index];
    labels[index] = islandId;
    for (let next = toVisit.pop(); next !== undefined; next = toVisit.pop()) {
      const coordinate = { column: next % widthTiles, row: Math.floor(next / widthTiles) };
      for (const neighbour of edgeNeighboursOf({ widthTiles, heightTiles }, coordinate)) {
        const neighbourIndex = neighbour.row * widthTiles + neighbour.column;
        if (terrain[neighbourIndex] !== 'ocean' && labels[neighbourIndex] === null) {
          labels[neighbourIndex] = islandId;
          toVisit.push(neighbourIndex);
        }
      }
    }
  });
  return labels;
}
