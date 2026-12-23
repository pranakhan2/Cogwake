// Chapter 5 has no dead ends: a player who does only what the goal card says
// raises the airship dock, flies to the sky island and brings its crystal
// home. It is played on from the end of chapter 4 as the same player leaves
// it, with what is really in the stores that day and really coming in.
// Run with PRINT_GUIDANCE=1 to see what the player did.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterFour } from './chapterFourStart';
import { followTheGoalCard } from './guidedPlayer';

const seeds = [1, 2, 3, 4, 5, 6];
/** Chapter 4 from its prepared start, then chapter 5, in which the iron island has to be settled again: that start leaves it bare. */
const limitSeconds = 130 * 60;
const longestAcceptableStuckSeconds = 30;
/** For each ship, as farClayDiggings.test.ts counts them, with one over: never the same goods put on and taken off by turns. */
const mostChangesOfLoad = 9;
const realTimeAllowanceMilliseconds = 900_000;

/** The goals sail to one island at a time, so what is loaded after a route is charted goes on that route's ship. */
function changesOfLoadForEachShip(log: readonly string[]): number[] {
  const changes: number[] = [];
  for (const line of log) {
    if (line.includes(' chartSeaRoute: ')) {
      changes.push(0);
    } else if (line.includes(': loaded ')) {
      changes.push((changes.pop() ?? 0) + 1);
    }
  }
  return changes;
}

describe('following the goal card through chapter 5', () => {
  it.each(seeds)('brings the crystal home (seed %i)', (seed) => {
    const record = followTheGoalCard(new PlaythroughGame(seed, startOfChapterFour(seed)), limitSeconds, 'crystalHome');
    const story = record.log.join('\n');
    if (import.meta.env.PRINT_GUIDANCE !== undefined) {
      console.log(`chapter 5, seed ${seed}\n${story}`);
    }
    expect(record.completedAtSeconds.get('crystalHome'), story).toBeDefined();
    expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
    for (const changes of changesOfLoadForEachShip(record.log)) {
      expect(changes, story).toBeLessThanOrEqual(mostChangesOfLoad);
    }
  }, realTimeAllowanceMilliseconds);
});
