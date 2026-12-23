// No dead ends: from several wrong ways of starting, a player who does only
// what the goal card says reaches the early goals within the first ten
// minutes, never waits long on advice it cannot act on, and finishes the
// whole first chapter. For the player who starts well it also prints how long
// each goal took (see pacing). Run with PRINT_GUIDANCE=1 to see what the
// player did.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from './guidedPlayer';
import { longestChapterMinutes, longestGoalMinutes, pacingLine, pacingOf } from './pacing';
import { followsFromTheStart, wrongStarts } from './wrongStarts';

/** Every seed the brief asks for. */
const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const tenMinutesSeconds = 10 * 60;
const timeLimitSeconds = 120 * 60;
/** Advice that names an action the player cannot take for this long is a dead end in all but name. */
const longestAcceptableStuckSeconds = 30;
/**
 * Reading the goal card every simulated second for up to two hours takes
 * half a minute of real time on a quiet machine, and more with the rest of
 * the suite running alongside.
 */
const realTimeAllowanceMilliseconds = 150_000;

describe('following the goal card', () => {
  for (const wrongStart of wrongStarts) {
    it.each(seeds)(`recovers from ${wrongStart.name} (seed %i)`, (seed) => {
      const game = new PlaythroughGame(seed);
      wrongStart.play(game);
      const record = followTheGoalCard(game, timeLimitSeconds);
      const story = record.log.join('\n');
      if (import.meta.env.PRINT_GUIDANCE !== undefined) {
        console.log(`${wrongStart.name}, seed ${seed}\n${story}`);
      }
      expect(record.completedAtSeconds.get('firstLine') ?? Infinity, story).toBeLessThanOrEqual(tenMinutesSeconds);
      expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
      expect(record.completedAtSeconds.get('firstPour'), story).toBeDefined();
      if (wrongStart === followsFromTheStart) {
        const pacing = pacingOf(record.completedAtSeconds);
        console.log(pacingLine(seed, pacing));
        expect(pacing.totalMinutes).toBeLessThanOrEqual(longestChapterMinutes);
        expect(Math.max(...pacing.minutesPerGoal.values()), pacingLine(seed, pacing)).toBeLessThanOrEqual(longestGoalMinutes);
      }
    }, realTimeAllowanceMilliseconds);
  }
});
