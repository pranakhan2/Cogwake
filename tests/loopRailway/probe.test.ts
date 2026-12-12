import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { generateWorld } from '../../src/simulation/world/generateWorld';
it('sizes', () => {
  const start = performance.now();
  const world = generateWorld(1, gameData);
  console.log('gen ms', performance.now() - start, world.map.widthTiles, world.map.heightTiles);
  const counts: Record<string, number> = {};
  for (const tile of world.map.tiles) if (tile.islandId) counts[tile.islandId] = (counts[tile.islandId] ?? 0) + 1;
  console.log(counts);
});
