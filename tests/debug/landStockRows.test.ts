// The debug window's land stock: one row per producer working the land, the
// same lines in the diagnostic report, and the cheat that sets the land in a
// producer's reach.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { landStockRows } from '../../src/debug/tabs/land/landStockRows';
import { debugSetLandStock } from '../../src/debug/tools/developmentCheats';
import { summariseState } from '../../src/debug/tools/stateSummary';
import { averageShare, runMinutes, staffedProducer, tilesOf, worldWithGround, type TileBlock } from '../naturalResources/landTestGround';

const patch: TileBlock = { fromColumn: 6, toColumn: 7, fromRow: 3, toRow: 7 };

describe('the debug land stock', () => {
  it('lists each producer working the land with its stock and outlook, and puts the same in the report', () => {
    const state = worldWithGround('forest', [patch]);
    const camp = staffedProducer(state, 'lumberCamp', 5, 5);
    runMinutes(state, 2);
    const [row] = landStockRows(state, gameData, 'all');
    expect(row?.buildingId).toBe(camp.id);
    expect(row?.ground).toBe('forest × 10 tiles');
    const fullForest = 10 * (gameData.naturalResources.grounds.find((ground) => ground.terrain === 'forest')?.fullAmountPerTile ?? 0);
    expect(row?.stock).toMatch(new RegExp(` / ${fullForest} \\(\\d+%\\)`));
    expect(row?.outlook).toMatch(/pace 1\.00; settles \d+%/);
    expect(summariseState(state, gameData).landStock).toHaveLength(1);
  });

  it('sets the land in a producer\'s reach with the cheat', () => {
    const state = worldWithGround('forest', [patch]);
    const camp = staffedProducer(state, 'lumberCamp', 5, 5);
    expect(debugSetLandStock(state, gameData, camp.id, 25)).toMatch(/Set 10 forest tiles/);
    expect(averageShare(state, 'forest', tilesOf(state, patch))).toBeCloseTo(0.25);
  });
});
