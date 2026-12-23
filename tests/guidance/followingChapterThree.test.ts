// Chapter 3 has no dead ends: a player who does only what the goal card says
// finds the reed shoals and brings clay home, from a prepared start and, on
// one seed, straight through all three chapters from a new game. Run with
// PRINT_GUIDANCE=1 to see what the player did.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterThree } from './chapterThreeStart';
import { followTheGoalCard, type GuidedRecord } from './guidedPlayer';

/**
 * Not seed 2: there a river parts the depot from the harbour, this start has
 * none of the track chapter 1 leaves across it, and the harbour's own wood
 * runs out. clayGoalAdvice.test.ts checks what Ada says then.
 */
const seeds = [1, 3, 4, 5, 6];
const chapterThreeLimitSeconds = 60 * 60;
const seedPlayedStraightThrough = 3;
const wholeStoryLimitSeconds = 180 * 60;
const longestAcceptableStuckSeconds = 30;
const realTimeAllowanceMilliseconds = 900_000;

function expectClayHomeWithoutSticking(record: GuidedRecord, title: string): void {
  const story = record.log.join('\n');
  if (import.meta.env.PRINT_GUIDANCE !== undefined) {
    console.log(`${title}\n${story}`);
  }
  expect(record.completedAtSeconds.get('clayHome'), story).toBeDefined();
  expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
}

describe('following the goal card through chapter 3', () => {
  it.each(seeds)('brings clay home (seed %i)', (seed) => {
    const record = followTheGoalCard(new PlaythroughGame(seed, startOfChapterThree(seed)), chapterThreeLimitSeconds, 'clayHome');
    expectClayHomeWithoutSticking(record, `chapter 3, seed ${seed}`);
  }, realTimeAllowanceMilliseconds);
});

describe('following the goal card from a new game through chapters 1, 2 and 3', () => {
  it(`brings clay home (seed ${seedPlayedStraightThrough})`, () => {
    const record = followTheGoalCard(new PlaythroughGame(seedPlayedStraightThrough), wholeStoryLimitSeconds, 'clayHome');
    expectClayHomeWithoutSticking(record, `all chapters, seed ${seedPlayedStraightThrough}`);
  }, realTimeAllowanceMilliseconds);
});
