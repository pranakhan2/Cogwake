// A small hand-made world for testing the economy, population and
// progression systems: a rectangle of grass that is all home island, with an
// optional strip of ocean and an iron island to its east. Buildings are put
// up directly, finished, without placement rules or payment, at exact tiles;
// a cottage comes with its residents already in, and a producer standing on
// plain grass gets its ground (forest, rock, soil or ore) laid round it, as
// placement would require.

import { gameData, type BuildingKind, type GameData, type ResourceAmounts } from '../../src/game-data';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { moveResidentsIn } from '../../src/simulation/population/housing';
import type { Building, GameState, Island, Tile, TileMap, Worker } from '../../src/simulation/GameState';
import type { SimulationSystem } from '../../src/simulation/SimulationSystem';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { requireValue } from './testWorld';
import { emptyStatistics } from '../../src/simulation/statistics';
import { createLevelHeightField } from '../../src/simulation/terrain/heightField';
import { createEmptyRoadNetwork } from '../../src/simulation/roads/roadState';
import { createEmptyCartFleet } from '../../src/simulation/roads/cartState';
import { createUntouchedNaturalResources } from '../../src/simulation/naturalResources/naturalResourceState';
import { groundHarvestedBy } from '../../src/simulation/naturalResources/groundRules';
import { workedTilesOf } from '../../src/simulation/naturalResources/workingArea';

export interface SmallWorldOptions {
  readonly widthTiles?: number;
  readonly heightTiles?: number;
  /** If set, this column is ocean and every column east of it is the iron island. */
  readonly oceanColumn?: number;
  /** Extra ocean tiles inside the home island, as "column,row". */
  readonly oceanTiles?: readonly string[];
}

export const homeIslandId = islandIdFor('home');
export const ironIslandId = islandIdFor('iron');

export function createSmallWorld(options: SmallWorldOptions = {}): GameState {
  const widthTiles = options.widthTiles ?? 40;
  const heightTiles = options.heightTiles ?? 20;
  const tiles: Tile[] = [];
  for (let row = 0; row < heightTiles; row += 1) {
    for (let column = 0; column < widthTiles; column += 1) {
      tiles.push(tileFor(column, row, options));
    }
  }
  const islands: Record<string, Island> = {
    [homeIslandId]: { id: homeIslandId, role: 'home', name: 'Home island', centreTile: { column: 1, row: 1 }, settlerArrivalProgress: 0 },
  };
  if (options.oceanColumn !== undefined) {
    islands[ironIslandId] = {
      id: ironIslandId,
      role: 'iron',
      name: 'Iron island',
      centreTile: { column: options.oceanColumn + 1, row: 1 },
      settlerArrivalProgress: 0,
    };
  }
  return stateWithMap({ widthTiles, heightTiles, tiles }, islands);
}

/** A game state on this map with no buildings, workers, transport or progress. */
export function stateWithMap(map: TileMap, islands: Record<string, Island>): GameState {
  return {
    seed: 1,
    tick: 0,
    nextEntityNumber: 1,
    randomState: 1,
    map,
    heights: createLevelHeightField(map),
    waterways: [],
    islands,
    buildings: {},
    workers: {},
    railways: {},
    roads: createEmptyRoadNetwork(),
    carts: createEmptyCartFleet(),
    works: {},
    seaRoutes: {},
    naturalResources: createUntouchedNaturalResources(),
    progression: {
      completedMilestoneIds: [],
      currentMilestoneProgress: null,
      countsWhenMilestoneBegan: emptyStatistics(),
    },
    statistics: emptyStatistics(),
  };
}

function tileFor(column: number, row: number, options: SmallWorldOptions): Tile {
  const isOcean = column === options.oceanColumn || (options.oceanTiles ?? []).includes(`${column},${row}`);
  if (isOcean) {
    return { terrain: 'ocean', islandId: null, buildingId: null };
  }
  const isIronIsland = options.oceanColumn !== undefined && column > options.oceanColumn;
  return { terrain: 'grass', islandId: isIronIsland ? ironIslandId : homeIslandId, buildingId: null };
}

export function build(
  state: GameState,
  kind: BuildingKind,
  column: number,
  row: number,
  storage: ResourceAmounts = {},
): Building {
  const building = constructBuilding(state, gameData, kind, { column, row });
  building.storage = { ...storage };
  layGroundIfNoneInReach(state, building);
  moveResidentsIn(state, building, gameData.buildings[kind].housing?.residentCount ?? 0);
  return building;
}

/** Lays the producer's ground over its working area if none of it is there yet. */
function layGroundIfNoneInReach(state: GameState, producer: Building): void {
  const ground = groundHarvestedBy(gameData, producer.kind);
  if (ground === null || workedTilesOf(state, ground, producer).length > 0) {
    return;
  }
  const radius = ground.workingRadiusTiles;
  for (let row = producer.tile.row - radius; row <= producer.tile.row + radius; row += 1) {
    for (let column = producer.tile.column - radius; column <= producer.tile.column + radius; column += 1) {
      const index = row * state.map.widthTiles + column;
      const tile = state.map.tiles[index];
      const onMap = column >= 0 && column < state.map.widthTiles && row >= 0 && row < state.map.heightTiles;
      if (onMap && tile !== undefined && tile.terrain === 'grass' && tile.islandId === producer.islandId) {
        state.map.tiles[index] = { ...tile, terrain: ground.terrain };
      }
    }
  }
}

export function residentsOf(state: GameState, cottage: Building): Worker[] {
  return (cottage.housing?.residentWorkerIds ?? []).map((workerId) => requireValue(state.workers[workerId], workerId));
}

/** Makes `worker` the employee of `workplace`, as job assignment would. */
export function employ(worker: Worker, workplace: Building): void {
  worker.workplaceId = workplace.id;
  workplace.assignedWorkerIds.push(worker.id);
}

/** Puts the worker on site at their workplace, mid-shift. */
export function putAtWork(worker: Worker, workplace: Building, data: GameData = gameData): void {
  employ(worker, workplace);
  worker.activity = { kind: 'atWork', shiftSecondsRemaining: data.workers.shiftLengthSeconds };
  worker.position = { column: workplace.tile.column, row: workplace.tile.row };
}

export function ticksIn(seconds: number, data: GameData = gameData): number {
  return Math.round(seconds * data.simulation.ticksPerSecond);
}

export function runTicks(state: GameState, ticks: number, systems: readonly SimulationSystem[], data: GameData = gameData): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    for (const system of systems) {
      system(state, data);
    }
    // As the Simulation does: the railway's dispatcher and waiting times go by the tick.
    state.tick += 1;
  }
}

/** Runs the systems tick by tick until `isDone` holds; fails the test if it never does. */
export function runUntil(
  state: GameState,
  isDone: () => boolean,
  systems: readonly SimulationSystem[],
  maximumTicks = 10_000,
  data: GameData = gameData,
): number {
  for (let tick = 0; tick < maximumTicks; tick += 1) {
    if (isDone()) {
      return tick;
    }
    runTicks(state, 1, systems, data);
  }
  throw new Error(`Condition not reached within ${maximumTicks} ticks`);
}
