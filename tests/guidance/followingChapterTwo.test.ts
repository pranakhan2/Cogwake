// Chapter 2 has no dead ends: from a settled home island with chapter 1 done,
// a player who does only what the goal card says gets fish eaten, finds the
// black isle and brings coal home. Run with PRINT_GUIDANCE=1 to see what the
// player did.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterTwo } from './chapterTwoStart';
import { followTheGoalCard } from './guidedPlayer';

const seeds = [1, 2, 3, 4, 5, 6];
const timeLimitSeconds = 90 * 60;
const longestAcceptableStuckSeconds = 30;
const realTimeAllowanceMilliseconds = 300_000;

describe('following the goal card through chapter 2', () => {
  it.each(seeds)('brings coal home (seed %i)', (seed) => {
    const record = followTheGoalCard(new PlaythroughGame(seed, startOfChapterTwo(seed)), timeLimitSeconds, 'coalHome');
    const story = record.log.join('\n');
    if (import.meta.env.PRINT_GUIDANCE !== undefined) {
      console.log(`seed ${seed}\n${story}`);
    }
    expect(record.completedAtSeconds.get('coalHome'), story).toBeDefined();
    expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
  }, realTimeAllowanceMilliseconds);
});
