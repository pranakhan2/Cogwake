// The simulation is deterministic: a whole playthrough comes out the same
// every time, and saving, quitting and reloading along the way changes
// nothing. The player follows the goal card; for the reloads the commands
// they gave are given again at the same moments, as the goal card forgets
// how long a goal has stood still when the game is closed.

import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/simulation';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { PlaythroughGame, type SubmittedCommand } from './playthroughGame';

const seed = 7;
const timeLimitSeconds = 120 * 60;
/** Reloads in every phase: before the railway, with trains running, with the ship at sea, while smelting. */
const reloadTimesSeconds = [90, 5 * 60 + 17, 10 * 60 + 3, 15 * 60, 18 * 60 + 41, 30 * 60];
const realTimeAllowanceMilliseconds = 300_000;

function followedToTheEnd() {
  const game = new PlaythroughGame(seed);
  const record = followTheGoalCard(game, timeLimitSeconds);
  return { game, record };
}

/** Plays the commands again up to the given moment, closing and reopening the game at each of the reload times. */
function playedAgain(commands: readonly SubmittedCommand[], untilSeconds: number, reloadAtSeconds: readonly number[]): GameState {
  const game = new PlaythroughGame(seed);
  let next = 0;
  while (game.elapsedSeconds < untilSeconds) {
    for (let due = commands[next]; due !== undefined && due.tick === game.state.tick; due = commands[next]) {
      game.submit(due.command);
      next += 1;
    }
    game.waitOneSecond();
    if (reloadAtSeconds.includes(game.elapsedSeconds)) {
      game.saveAndReload();
    }
  }
  expect(next).toBe(commands.length);
  return game.state;
}

describe('a whole playthrough', () => {
  it('plays out exactly the same way twice from the same seed', () => {
    const first = followedToTheEnd();
    const second = followedToTheEnd();
    expect(first.game.hasCompleted('firstPour')).toBe(true);
    expect(second.record).toEqual(first.record);
    expect(second.game.state).toEqual(first.game.state);
  }, realTimeAllowanceMilliseconds);

  it('plays out the same when the player saves, quits and reloads along the way', () => {
    const { game } = followedToTheEnd();
    expect(game.elapsedSeconds).toBeGreaterThan(Math.max(...reloadTimesSeconds));
    expect(playedAgain(game.commandsSubmitted, game.elapsedSeconds, [])).toEqual(game.state);
    expect(playedAgain(game.commandsSubmitted, game.elapsedSeconds, reloadTimesSeconds)).toEqual(game.state);
  }, realTimeAllowanceMilliseconds);
});
