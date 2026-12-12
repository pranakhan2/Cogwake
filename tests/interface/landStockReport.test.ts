// What the inspector tells the player about the land a producer works: a
// verdict on whether it will hold at this rate, and the next sensible step
// when it will not.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { landStockReportFor } from '../../src/interface/queries/landStock';
import type { Building, GameState } from '../../src/simulation';
import { requireValue } from '../helpers/testWorld';
import { runMinutes, setShare, staffedProducer, tilesOf, worldWithGround, type TileBlock } from '../naturalResources/landTestGround';

const patch: TileBlock = { fromColumn: 6, toColumn: 7, fromRow: 3, toRow: 7 };

function reportFor(state: GameState, producer: Building) {
  return requireValue(landStockReportFor(state, gameData, producer), 'land stock report');
}

describe('the land stock report', () => {
  it('says an untouched forest is thick with trees', () => {
    const state = worldWithGround('forest', [patch]);
    const camp = staffedProducer(state, 'lumberCamp', 5, 5);
    runMinutes(state, 1 / 600);
    const report = reportFor(state, camp);
    expect(report.title).toBe('Forest in reach');
    expect(report.verdict).toMatch(/Thick with trees/);
    expect(report.shareOfFull).toBe(1);
  });

  it('reassures the player that one camp on a decent patch can go on for ever', () => {
    const state = worldWithGround('forest', [patch]);
    const camp = staffedProducer(state, 'lumberCamp', 5, 5);
    runMinutes(state, 40);
    const report = reportFor(state, camp);
    expect(report.verdict).toMatch(/about as fast as the forest grows back|settle about \d+% full/);
    expect(report.tone).not.toBe('warning');
    expect(report.advice).toBeNull();
  });

  it('warns that crowded camps fell faster than the forest grows, with the minutes left and fewer camps as the fix', () => {
    const state = worldWithGround('forest', [patch]);
    const camps = [3, 5, 7].map((row) => staffedProducer(state, 'lumberCamp', 5, row));
    runMinutes(state, 4);
    const report = reportFor(state, requireValue(camps[1], 'camp'));
    expect(report.verdict).toMatch(/faster than the forest grows back: about (a minute|\d+ minutes) left at this rate/);
    expect(report.tone).toBe('warning');
    expect(report.advice).toMatch(/2 other camps work the same patch\. Fewer camps here/);
  });

  it('says when nothing is left to fell and that resting the patch brings it back', () => {
    const lonelyTree: TileBlock = { fromColumn: 6, toColumn: 6, fromRow: 5, toRow: 5 };
    const state = worldWithGround('forest', [lonelyTree]);
    const camp = staffedProducer(state, 'lumberCamp', 5, 5);
    setShare(state, 'forest', tilesOf(state, lonelyTree), 0.02);
    runMinutes(state, 1 / 60);
    const report = reportFor(state, camp);
    expect(report.verdict).toMatch(/Nothing left to fell in reach/);
    expect(report.advice).toMatch(/Left alone for a few minutes the forest grows back/);
  });

  it('says a rested forest is recovering', () => {
    const state = worldWithGround('forest', [patch]);
    const camp = staffedProducer(state, 'lumberCamp', 5, 5);
    for (const workerId of camp.assignedWorkerIds) {
      requireValue(state.workers[workerId], 'worker').activity = { kind: 'idle' };
    }
    setShare(state, 'forest', tilesOf(state, patch), 0.4);
    runMinutes(state, 3);
    expect(reportFor(state, camp).verdict).toMatch(/The forest grows back faster than it is worked/);
  });

  it('speaks of the rock a quarry works in its own words', () => {
    const state = worldWithGround('rock', [patch]);
    const quarry = staffedProducer(state, 'quarry', 5, 5);
    runMinutes(state, 1 / 600);
    expect(reportFor(state, quarry).title).toBe('Rock in reach');
  });
});
