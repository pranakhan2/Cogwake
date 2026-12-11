import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { generateWorld } from '../../src/simulation/world/generateWorld';
import { carveWaterways } from '../../src/simulation/terrain/waterways';
import { generateHeightField } from '../../src/simulation/terrain/generateHeightField';
it('probe', () => {
  for (const seed of [1, 2, 3]) {
    const world = generateWorld(seed, gameData);
    const carved = carveWaterways(world.map, world.islands, seed);
    const h = generateHeightField(carved.map, world.islands, seed);
    console.log('seed', seed, carved.waterways.map((w) => `${w.islandId}:${w.settings.kind}:${w.waterTiles.length}`).join(' '));
    for (let r = 8; r < 40; r++) {
      let line = '';
      for (let c = 2; c < 62; c++) {
        const t = carved.map.tiles[r * 64 + c]!;
        line += t.terrain === 'ocean' ? (world.map.tiles[r*64+c]!.terrain==='ocean' ? ' ' : '~') : String(h.levels[r * 64 + c]);
      }
      console.log(line);
    }
  }
});
