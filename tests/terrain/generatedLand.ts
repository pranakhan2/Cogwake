// The generated world as the railway will see it: a new game (with the home
// depot placed), its waterways carved, then heights generated on the carved
// map, all from one seed. Shared by the terrain and loop-guarantee tests.

import { createNewGame } from '../../src/simulation/world/createNewGame';
import type { GameState } from '../../src/simulation/GameState';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { carveWaterways, type Waterway } from '../../src/simulation/terrain/waterways';
import { generateHeightField } from '../../src/simulation/terrain/generateHeightField';
import type { HeightField } from '../../src/simulation/terrain/heightField';
import type { TileMap } from '../../src/simulation/world/worldState';

export const homeIslandId = islandIdFor('home');
export const ironIslandId = islandIdFor('iron');

export interface GeneratedLand {
  readonly game: GameState;
  /** The map before carving, as world generation makes it today. */
  readonly uncarvedMap: TileMap;
  readonly map: TileMap;
  readonly waterways: readonly Waterway[];
  readonly heights: HeightField;
}

export function generatedLand(seed: number): GeneratedLand {
  const game = createNewGame(seed);
  const carved = carveWaterways(game.map, game.islands, seed);
  return {
    game,
    uncarvedMap: game.map,
    map: carved.map,
    waterways: carved.waterways,
    heights: generateHeightField(carved.map, game.islands, seed),
  };
}

/** Seeds the generated-land tests run over. */
export const testSeeds: readonly number[] = Array.from({ length: 40 }, (_unused, index) => 1 + index * 7919);
