// Chapter 2 has no dead ends: from a settled home island with chapter 1 done,
// a player who does only what the goal card says gets fish eaten, finds the
// black isle, brings coal home and makes steel. Run with PRINT_GUIDANCE=1 to see what the
// player did.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterTwo } from './chapterTwoStart';
import { followTheGoalCard } from './guidedPlayer';

const seeds = [1, 2, 3, 4, 5, 6];
const timeLimitSeconds = 90 * 60;
/**
 * On seeds 1, 2 and 6 a river parts the depot from the harbour. Chapter 1's
 * advice leaves a railway across it, which this start does not have, so iron
 * in the depot cannot travel there; steelGoalAdvice.test.ts checks what Ada says then.
 */
const seedsWithNoRiverBetween = [3, 4, 5];
const longestAcceptableStuckSeconds = 30;
const realTimeAllowanceMilliseconds = 900_000;

/** Both chapters by the goal card alone; seed 6 is the town with one lumber camp and a hungry smelter. */
const seedsPlayedFromTheStart = [3, 6];
const bothChaptersLimitSeconds = 150 * 60;

describe('following the goal card from a new game to the first steel', () => {
  it.each(seedsPlayedFromTheStart)('never sticks (seed %i)', (seed) => {
    const record = followTheGoalCard(new PlaythroughGame(seed), bothChaptersLimitSeconds, 'firstSteel');
    const story = record.log.join('\n');
    expect(record.completedAtSeconds.get('firstSteel'), story).toBeDefined();
    expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
  }, realTimeAllowanceMilliseconds);
});

describe('following the goal card through chapter 2', () => {
  const starts = [
    ...seeds.map((seed) => ({ seed, ironStore: 'harbour' as const })),
    ...seedsWithNoRiverBetween.map((seed) => ({ seed, ironStore: 'depot' as const })),
  ];
  it.each(starts)('makes the first steel, with the iron in the $ironStore (seed $seed)', ({ seed, ironStore }) => {
    const record = followTheGoalCard(new PlaythroughGame(seed, startOfChapterTwo(seed, ironStore)), timeLimitSeconds, 'firstSteel');
    const story = record.log.join('\n');
    if (import.meta.env.PRINT_GUIDANCE !== undefined) {
      console.log(`seed ${seed}\n${story}`);
    }
    expect(record.completedAtSeconds.get('firstSteel'), story).toBeDefined();
    expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
  }, realTimeAllowanceMilliseconds);
});
