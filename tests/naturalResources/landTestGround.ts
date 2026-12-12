// A small world for the natural resource tests: plain grass with patches of
// a harvested ground laid where the test asks, producers staffed by fed
// workers who stay at work, and carts imagined to take every batch away at
// once, so only the land decides how fast the producers work.

import { gameData, type BuildingKind, type TerrainKind } from '../../src/game-data';
import { advanceProduction } from '../../src/simulation/economy/productionSystem';
import type { Building, GameState } from '../../src/simulation/GameState';
import { groundRuleFor, shareOfFullOnTile } from '../../src/simulation/naturalResources/groundRules';
import { advanceNaturalResources } from '../../src/simulation/naturalResources/naturalResourceSystem';
import type { SimulationSystem } from '../../src/simulation/SimulationSystem';
import { build, createSmallWorld, putAtWork, residentsOf, runTicks, ticksIn } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

export interface TileBlock {
  readonly fromColumn: number;
  readonly toColumn: number;
  readonly fromRow: number;
  readonly toRow: number;
}

/** Grass with each block laid as `terrain`. */
export function worldWithGround(terrain: TerrainKind, blocks: readonly TileBlock[]): GameState {
  const state = createSmallWorld();
  for (const block of blocks) {
    for (let row = block.fromRow; row <= block.toRow; row += 1) {
      for (let column = block.fromColumn; column <= block.toColumn; column += 1) {
        const index = row * state.map.widthTiles + column;
        state.map.tiles[index] = { ...requireValue(state.map.tiles[index], 'tile'), terrain };
      }
    }
  }
  return state;
}

/** The tile indices of a block, row by row. */
export function tilesOf(state: GameState, block: TileBlock): number[] {
  const indices: number[] = [];
  for (let row = block.fromRow; row <= block.toRow; row += 1) {
    for (let column = block.fromColumn; column <= block.toColumn; column += 1) {
      indices.push(row * state.map.widthTiles + column);
    }
  }
  return indices;
}

/** A finished producer with every post filled by a fed worker who never leaves. */
export function staffedProducer(state: GameState, kind: BuildingKind, column: number, row: number): Building {
  const producer = build(state, kind, column, row);
  const cottage = build(state, 'cottage', column, row + 6);
  requireValue(cottage.housing, 'housing').residentsAreFed = true;
  const posts = gameData.buildings[kind].workerPosts;
  for (const worker of residentsOf(state, cottage).slice(0, posts)) {
    putAtWork(worker, producer);
  }
  return producer;
}

/** Carts that take every finished batch away at once, so no producer waits for room. */
const takeEverythingAway: SimulationSystem = (state) => {
  for (const building of Object.values(state.buildings)) {
    if (building.production !== null) {
      building.storage = {};
    }
  }
};

export const landSystems: readonly SimulationSystem[] = [advanceProduction, advanceNaturalResources, takeEverythingAway];

export function runMinutes(state: GameState, minutes: number, systems: readonly SimulationSystem[] = landSystems): void {
  runTicks(state, ticksIn(minutes * 60), systems);
}

/** The average share of full over these tiles. */
export function averageShare(state: GameState, terrain: TerrainKind, tileIndices: readonly number[]): number {
  const ground = requireValue(groundRuleFor(gameData, terrain), 'ground rule');
  return tileIndices.reduce((total, tileIndex) => total + shareOfFullOnTile(state, ground, tileIndex), 0) / tileIndices.length;
}

/** Sets every one of these tiles to `share` of full. */
export function setShare(state: GameState, terrain: TerrainKind, tileIndices: readonly number[], share: number): void {
  const ground = requireValue(groundRuleFor(gameData, terrain), 'ground rule');
  for (const tileIndex of tileIndices) {
    state.naturalResources.amountByTileIndex[tileIndex] = share * ground.fullAmountPerTile;
  }
}
