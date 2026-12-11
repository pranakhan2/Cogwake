// The generated world as the railway will see it: a new game (with the home
// depot placed) and the land its world generation finished with: the painted
// map before carving, the carved map, waterways and heights, all from the
// attempt that met every guarantee. Shared by the terrain and loop-guarantee tests.

import { gameData } from '../../src/game-data';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import type { GameState } from '../../src/simulation/GameState';
import { islandIdFor, keptAttempt } from '../../src/simulation/world/generateWorld';
import type { Waterway } from '../../src/simulation/terrain/waterways';
import type { HeightField } from '../../src/simulation/terrain/heightField';
import type { TileMap } from '../../src/simulation/world/worldState';

export const homeIslandId = islandIdFor('home');
export const ironIslandId = islandIdFor('iron');

export interface GeneratedLand {
  readonly game: GameState;
  /** The painted map before carving, from the attempt world generation kept. */
  readonly uncarvedMap: TileMap;
  /** The finished map as the new game holds it: carved, scraps dropped, the depot standing. */
  readonly map: TileMap;
  readonly waterways: readonly Waterway[];
  readonly heights: HeightField;
  /** The seed the kept attempt carved and raised its land with. */
  readonly landSeed: number;
}

export function generatedLand(seed: number): GeneratedLand {
  const game = createNewGame(seed);
  const { painted, landSeed, world } = keptAttempt(seed, gameData);
  return { game, uncarvedMap: painted.map, map: game.map, waterways: world.waterways, heights: world.heights, landSeed };
}

/** Seeds the generated-land tests run over. */
export const testSeeds: readonly number[] = Array.from({ length: 40 }, (_unused, index) => 1 + index * 7919);
