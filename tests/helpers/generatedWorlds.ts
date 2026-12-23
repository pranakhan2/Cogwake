// Worlds for the tests that check a promise on many seeds. The everyday run
// checks a small sample of each file's seeds; the release run checks them
// all (the two vitest configs say which, through `checksEverySeed`). Each
// seed's world is generated once per test file, however many tests read it.

import { inject } from 'vitest';
import { gameData } from '../../src/game-data';
import { createNewGame, type GameState } from '../../src/simulation';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Set by the configs: false for `npm test`, true for `npm run test:release`. */
    readonly checksEverySeed: boolean;
  }
}

/** Enough different coastlines to catch a broken rule every day; rare worlds are the release run's job. */
const everydaySeedCount = 4;

/** All of the seeds in a release run, the first few in the everyday run. */
export function seedsForThisRun(releaseSeeds: readonly number[]): readonly number[] {
  return inject('checksEverySeed') ? releaseSeeds : releaseSeeds.slice(0, everydaySeedCount);
}

const gamesBySeed = new Map<number, GameState>();

/** The new game of a seed, shared by the tests of a file: for reading only. */
export function generatedGame(seed: number): GameState {
  const game = gamesBySeed.get(seed) ?? createNewGame(seed);
  gamesBySeed.set(seed, game);
  return game;
}

/** The same game with every goal reached, so any building may be placed; the shared game itself is left as it was. */
export function withEverythingUnlocked(game: GameState): GameState {
  return { ...game, progression: { ...game.progression, completedMilestoneIds: gameData.milestones.map((milestone) => milestone.id) } };
}
