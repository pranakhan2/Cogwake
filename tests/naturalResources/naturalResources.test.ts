// The land's own resources: producers draw them down, the land grows back,
// and one producer on a decent patch can work for ever while a crowd of them
// strips it. See src/game-data/naturalResources for the numbers.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Building, GameState } from '../../src/simulation/GameState';
import { requireValue } from '../helpers/testWorld';
import { averageShare, landSystems, runMinutes, setShare, staffedProducer, tilesOf, worldWithGround, type TileBlock } from './landTestGround';

/** Ten forest tiles, all within a camp's working radius of (5, 5). */
const decentPatch: TileBlock = { fromColumn: 6, toColumn: 7, fromRow: 3, toRow: 7 };
const lumberCycleSeconds = gameData.buildings.lumberCamp.production?.cycleSeconds ?? 0;

function harvestOf(state: GameState, producer: Building) {
  return requireValue(state.naturalResources.producers[producer.id], 'harvest record');
}

function forestWithCamps(campRows: readonly number[]): { state: GameState; camps: Building[]; patch: number[] } {
  const state = worldWithGround('forest', [decentPatch]);
  const camps = campRows.map((row) => staffedProducer(state, 'lumberCamp', 5, row));
  return { state, camps, patch: tilesOf(state, decentPatch) };
}

describe('drawing down and growing back the land', () => {
  it('lets one lumber camp on a decent patch fell for ever: the forest settles about two thirds full and the camp never slows', () => {
    const { state, camps, patch } = forestWithCamps([5]);
    const camp = requireValue(camps[0], 'camp');
    let slowest = 1;
    for (let minute = 0; minute < 60; minute += 1) {
      runMinutes(state, 1);
      slowest = Math.min(slowest, harvestOf(state, camp).pace);
    }
    const shareAfterAnHour = averageShare(state, 'forest', patch);
    runMinutes(state, 30);
    expect(shareAfterAnHour).toBeGreaterThan(0.6);
    expect(shareAfterAnHour).toBeLessThan(0.8);
    expect(Math.abs(averageShare(state, 'forest', patch) - shareAfterAnHour)).toBeLessThan(0.03);
    expect(slowest).toBe(1);
    const fullSpeedBatches = (90 * 60) / lumberCycleSeconds;
    expect(camp.production?.completedCycles).toBeGreaterThanOrEqual(fullSpeedBatches - 2);
  });

  it('is drawn down slowly enough to watch over minutes, not seconds', () => {
    const { state, patch } = forestWithCamps([5]);
    runMinutes(state, 0.5);
    expect(averageShare(state, 'forest', patch)).toBeGreaterThan(0.95);
    runMinutes(state, 4.5);
    expect(averageShare(state, 'forest', patch)).toBeLessThan(0.85);
  });

  it('lets three camps crowded on one patch strip it within fifteen minutes, slowing them all', () => {
    const { state, camps, patch } = forestWithCamps([3, 5, 7]);
    runMinutes(state, 5);
    expect(averageShare(state, 'forest', patch)).toBeGreaterThan(0.15);
    runMinutes(state, 10);
    expect(averageShare(state, 'forest', patch)).toBeLessThan(0.15);
    for (const camp of camps) {
      expect(harvestOf(state, camp).pace).toBeLessThan(0.5);
    }
  });

  it('lets two camps on one patch strip it within about fifteen minutes', () => {
    const { state, patch } = forestWithCamps([4, 6]);
    runMinutes(state, 15);
    expect(averageShare(state, 'forest', patch)).toBeLessThan(0.2);
  });

  it('slows a producer in proportion once its reach falls below the slowing share', () => {
    const { state, camps, patch } = forestWithCamps([5]);
    const camp = requireValue(camps[0], 'camp');
    const slowsBelow = gameData.naturalResources.grounds.find((ground) => ground.terrain === 'forest')?.slowsBelowShareOfFull ?? 0;
    setShare(state, 'forest', patch, slowsBelow / 2);
    runMinutes(state, 1 / 600);
    expect(harvestOf(state, camp).pace).toBeCloseTo(0.5, 2);
  });

  it('stops a producer with less than a batch left in reach, saying why, and starts it again as the land grows back', () => {
    const lonelyTree: TileBlock = { fromColumn: 6, toColumn: 6, fromRow: 5, toRow: 5 };
    const state = worldWithGround('forest', [lonelyTree]);
    const camp = staffedProducer(state, 'lumberCamp', 5, 5);
    setShare(state, 'forest', tilesOf(state, lonelyTree), 1 / 22);
    runMinutes(state, 10 / 60);
    const progressWhenStopped = camp.production?.progressSeconds;
    runMinutes(state, 10 / 60);
    expect(camp.production?.stall).toBe('nothingLeftToHarvest');
    expect(camp.production?.progressSeconds).toBe(progressWhenStopped);
    runMinutes(state, 5);
    expect(camp.production?.completedCycles).toBeGreaterThan(0);
  });

  it('lets a stripped patch left alone grow back far enough to work again within several minutes', () => {
    const state = worldWithGround('forest', [decentPatch]);
    const patch = tilesOf(state, decentPatch);
    setShare(state, 'forest', patch, 0.03);
    runMinutes(state, 2);
    expect(averageShare(state, 'forest', patch)).toBeLessThan(0.15);
    runMinutes(state, 6);
    expect(averageShare(state, 'forest', patch)).toBeGreaterThan(0.3);
    runMinutes(state, 20);
    expect(averageShare(state, 'forest', patch)).toBeGreaterThan(0.95);
  });

  it('grows a felled tile back faster among standing trees than among other felled tiles', () => {
    const amongTrees: TileBlock = { fromColumn: 2, toColumn: 4, fromRow: 2, toRow: 4 };
    const amongStumps: TileBlock = { fromColumn: 12, toColumn: 14, fromRow: 2, toRow: 4 };
    const state = worldWithGround('forest', [amongTrees, amongStumps]);
    const centreAmongTrees = 3 * state.map.widthTiles + 3;
    const centreAmongStumps = 3 * state.map.widthTiles + 13;
    setShare(state, 'forest', [centreAmongTrees], 0.1);
    setShare(state, 'forest', tilesOf(state, amongStumps), 0.1);
    runMinutes(state, 2);
    const grownAmongTrees = averageShare(state, 'forest', [centreAmongTrees]) - 0.1;
    const grownAmongStumps = averageShare(state, 'forest', [centreAmongStumps]) - 0.1;
    expect(grownAmongTrees).toBeGreaterThan(2 * grownAmongStumps);
  });

  it('thins the forest outward from the camp: the nearest trees go first, but never all at once', () => {
    const { state } = forestWithCamps([5]);
    runMinutes(state, 10);
    const besideCamp = [4, 5, 6].map((row) => row * state.map.widthTiles + 6);
    const fartherOut = [3, 4, 5, 6, 7].map((row) => row * state.map.widthTiles + 7);
    expect(averageShare(state, 'forest', besideCamp)).toBeLessThan(averageShare(state, 'forest', fartherOut));
    expect(averageShare(state, 'forest', besideCamp)).toBeGreaterThan(0.2);
  });

  it('forgets a producer once it is demolished', () => {
    const { state, camps } = forestWithCamps([5]);
    runMinutes(state, 1 / 60);
    const camp = requireValue(camps[0], 'camp');
    delete state.buildings[camp.id];
    runMinutes(state, 1 / 600);
    expect(state.naturalResources.producers[camp.id]).toBeUndefined();
  });

  it('gives the same land from the same start, every time', () => {
    const first = forestWithCamps([3, 5, 7]).state;
    const second = forestWithCamps([3, 5, 7]).state;
    runMinutes(first, 12, landSystems);
    runMinutes(second, 12, landSystems);
    expect(second).toEqual(first);
  });
});
