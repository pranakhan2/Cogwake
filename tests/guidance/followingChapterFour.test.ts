// Chapter 4's opening has no dead ends: a player who does only what the goal
// card says lands on the copper island and brings copper home, from a
// prepared start. Run with PRINT_GUIDANCE=1 to see what the player did.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterFour } from './chapterFourStart';
import { followTheGoalCard } from './guidedPlayer';

const seeds = [1, 2, 3, 4, 5, 6];
const limitSeconds = 60 * 60;
const longestAcceptableStuckSeconds = 30;
/** As farClayDiggings.test.ts counts them, with one over: never the same goods put on and taken off by turns. */
const mostChangesOfLoad = 9;
const realTimeAllowanceMilliseconds = 900_000;

describe('following the goal card through the opening of chapter 4', () => {
  it.each(seeds)('brings copper home (seed %i)', (seed) => {
    const record = followTheGoalCard(new PlaythroughGame(seed, startOfChapterFour(seed)), limitSeconds, 'copperHome');
    const story = record.log.join('\n');
    if (import.meta.env.PRINT_GUIDANCE !== undefined) {
      console.log(`chapter 4, seed ${seed}\n${story}`);
    }
    expect(record.completedAtSeconds.get('copperHome'), story).toBeDefined();
    expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
    expect(record.log.filter((line) => line.includes(': loaded ')).length, story).toBeLessThanOrEqual(mostChangesOfLoad);
  }, realTimeAllowanceMilliseconds);
});
