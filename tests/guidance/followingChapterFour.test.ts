// Chapter 4 has no dead ends: a player who does only what the goal card says
// lands on the copper island, brings copper home, makes brass of it and
// raises the town clock, from a prepared start with no coal, clay or bricks
// coming in yet. Run with PRINT_GUIDANCE=1 to see what the player did.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterFour } from './chapterFourStart';
import { followTheGoalCard } from './guidedPlayer';

const seeds = [1, 2, 3, 4, 5, 6];
/** Three islands settled one after another, two of them long done in a game that came here by way of chapter 3. */
const limitSeconds = 75 * 60;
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

describe('following the goal card through chapter 4', () => {
  it.each(seeds)('raises the town clock (seed %i)', (seed) => {
    const record = followTheGoalCard(new PlaythroughGame(seed, startOfChapterFour(seed)), limitSeconds, 'townClock');
    const story = record.log.join('\n');
    if (import.meta.env.PRINT_GUIDANCE !== undefined) {
      console.log(`chapter 4, seed ${seed}\n${story}`);
    }
    expect(record.completedAtSeconds.get('townClock'), story).toBeDefined();
    expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
    for (const changes of changesOfLoadForEachShip(record.log)) {
      expect(changes, story).toBeLessThanOrEqual(mostChangesOfLoad);
    }
  }, realTimeAllowanceMilliseconds);
});
