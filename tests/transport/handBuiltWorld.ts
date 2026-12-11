// Small hand-drawn maps for transport tests, so routes can be predicted.
//
// Each character of a row is one tile:
//   ~ ocean   , shore   . grass   f forest   r rock   s fertile soil   o iron ore
// Land tiles joined by edges form an island; the first island found (row by
// row) is the home island, the second the iron island.

import { gameData, type BuildingKind, type TerrainKind } from '../../src/game-data';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { moveResidentsIn } from '../../src/simulation/population/housing';
import type { Building, GameState, Island, Tile, TileCoordinate, TrainLine } from '../../src/simulation/GameState';
import { connectStations } from '../../src/simulation/transport/connectStations';
import { advanceTrains } from '../../src/simulation/transport/trainSystem';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { edgeNeighboursOf, tileAt } from '../../src/simulation/world/tileMap';
import { emptyStatistics } from '../../src/simulation/statistics';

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
  const tiles: Tile[] = terrain.map((kind, index) => ({
    terrain: kind,
    islandId: islandIds[index] ?? null,
    buildingId: null,
  }));
  const islands: Record<string, Island> = {};
  islandRolesInOrder.forEach((role) => {
    const firstIndex = islandIds.indexOf(islandIdFor(role));
    if (firstIndex >= 0) {
      const centreTile = { column: firstIndex % widthTiles, row: Math.floor(firstIndex / widthTiles) };
      islands[islandIdFor(role)] = { id: islandIdFor(role), role, name: role, centreTile, settlerArrivalProgress: 0 };
    }
  });
  return {
    seed: 1,
    tick: 0,
    nextEntityNumber: 1,
    randomState: 1,
    map: { widthTiles, heightTiles, tiles },
    islands,
    buildings: {},
    workers: {},
    trackSegments: {},
    trainLines: {},
    seaRoutes: {},
    progression: {
      completedMilestoneIds: [],
      currentMilestoneProgress: null,
      countsWhenMilestoneBegan: emptyStatistics(),
    },
    statistics: emptyStatistics(),
  };
}

/** Puts a finished building on the tile without checking placement rules or paying for it; a cottage comes full. */
export function buildAt(state: GameState, kind: BuildingKind, column: number, row: number): Building {
  const building = constructBuilding(state, gameData, kind, { column, row });
  moveResidentsIn(state, building, gameData.buildings[kind].housing?.residentCount ?? 0);
  return building;
}

export function isLandTile(state: GameState, coordinate: TileCoordinate): boolean {
  const tile = tileAt(state.map, coordinate);
  return tile !== null && gameData.terrain[tile.terrain].isLand;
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
    floodFill(widthTiles, heightTiles, terrain, labels, index, islandIdFor(role));
  });
  return labels;
}

function floodFill(
  widthTiles: number,
  heightTiles: number,
  terrain: readonly TerrainKind[],
  labels: Array<string | null>,
  startIndex: number,
  islandId: string,
): void {
  const toVisit = [startIndex];
  labels[startIndex] = islandId;
  for (let index = toVisit.pop(); index !== undefined; index = toVisit.pop()) {
    const coordinate = { column: index % widthTiles, row: Math.floor(index / widthTiles) };
    for (const neighbour of edgeNeighboursOf({ widthTiles, heightTiles }, coordinate)) {
      const neighbourIndex = neighbour.row * widthTiles + neighbour.column;
      if (terrain[neighbourIndex] !== 'ocean' && labels[neighbourIndex] === null) {
        labels[neighbourIndex] = islandId;
        toVisit.push(neighbourIndex);
      }
    }
  }
}

/** Runs the connectStations command and returns the train line it created or extended. */
export function connect(state: GameState, from: Building, to: Building): TrainLine {
  const result = connectStations(state, gameData, {
    kind: 'connectStations',
    fromStationId: from.id,
    toStationId: to.id,
  });
  if (!result.succeeded || result.createdId === null) {
    throw new Error(`Test setup could not connect ${from.id} to ${to.id}`);
  }
  const line = state.trainLines[result.createdId];
  if (line === undefined) {
    throw new Error('connectStations succeeded without a train line');
  }
  return line;
}

/** Runs the train system for as many ticks as `seconds` of game time. */
export function runTrainsFor(state: GameState, seconds: number): void {
  const ticks = Math.round(seconds * gameData.simulation.ticksPerSecond);
  for (let tick = 0; tick < ticks; tick += 1) {
    advanceTrains(state, gameData);
  }
}

/** Runs the train system until `isDone` holds, failing after `maximumSeconds`. */
export function runTrainsUntil(state: GameState, isDone: () => boolean, maximumSeconds = 120): void {
  const maximumTicks = maximumSeconds * gameData.simulation.ticksPerSecond;
  for (let tick = 0; tick < maximumTicks; tick += 1) {
    if (isDone()) {
      return;
    }
    advanceTrains(state, gameData);
  }
  throw new Error(`Condition not reached within ${maximumSeconds} seconds`);
}

/** True if every step of the path crosses exactly one tile edge. */
export function stepsOnlyAcrossEdges(tiles: readonly TileCoordinate[]): boolean {
  return tiles.every((tile, index) => {
    const previous = tiles[index - 1];
    return previous === undefined || Math.abs(tile.column - previous.column) + Math.abs(tile.row - previous.row) === 1;
  });
}

/** How many times the path changes direction. */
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
