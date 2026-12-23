// Chapter 3 has no dead ends: a player who does only what the goal card says
// finds the reed shoals, brings clay home, fires bricks and raises a street
// of townhouses, from a prepared start and, on
// one seed, straight through all three chapters from a new game. Run with
// PRINT_GUIDANCE=1 to see what the player did.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterThree } from './chapterThreeStart';
import { followTheGoalCard, type GuidedRecord } from './guidedPlayer';

/**
 * Not seed 2: there a river parts the depot from the harbour, this start has
 * none of the track chapter 1 leaves across it, and the harbour's own wood
 * runs out. farClayDiggings.test.ts checks what Ada says then.
 */
const seeds = [3, 4, 5];
/**
 * There, too, a river parts the depot from the harbour, but the clay still
 * comes home. A brickworks by the harbour then has beds and no grain, until
 * the player lays track across: Ada has to say so, not wait.
 */
const seedsCutInTwo = [1, 6];
const secondsUntilTheBedsStandEmpty = 20 * 60;
const chapterThreeLimitSeconds = 120 * 60;
const seedPlayedStraightThrough = 3;
const wholeStoryLimitSeconds = 240 * 60;
const longestAcceptableStuckSeconds = 30;
const realTimeAllowanceMilliseconds = 900_000;

function expectTownhousesWithoutSticking(record: GuidedRecord, title: string): void {
  const story = record.log.join('\n');
  if (import.meta.env.PRINT_GUIDANCE !== undefined) {
    console.log(`${title}\n${story}`);
  }
  expect(record.completedAtSeconds.get('brickStreet'), story).toBeDefined();
  expect(record.longestStuckSeconds, `stuck on "${record.stuckOn}"\n${story}`).toBeLessThanOrEqual(longestAcceptableStuckSeconds);
}

describe('following the goal card through chapter 3', () => {
  it.each(seeds)('raises a street of townhouses (seed %i)', (seed) => {
    const record = followTheGoalCard(new PlaythroughGame(seed, startOfChapterThree(seed)), chapterThreeLimitSeconds, 'brickStreet');
    expectTownhousesWithoutSticking(record, `chapter 3, seed ${seed}`);
  }, realTimeAllowanceMilliseconds);
});

describe('with a river between the depot and the harbour, and no track yet', () => {
  it.each(seedsCutInTwo)('brings clay home, then says that food is cut off from the brickworks (seed %i)', (seed) => {
    const game = new PlaythroughGame(seed, startOfChapterThree(seed));
    const record = followTheGoalCard(game, secondsUntilTheBedsStandEmpty, 'firstBricks');
    expect(record.completedAtSeconds.get('clayHome')).toBeDefined();
    expect(adviseOnCurrentGoal(game.state, gameData)).toMatchObject({ id: 'foodCutOff', tone: 'problem' });
  }, realTimeAllowanceMilliseconds);
});

describe('following the goal card from a new game through chapters 1, 2 and 3', () => {
  it(`raises a street of townhouses (seed ${seedPlayedStraightThrough})`, () => {
    const record = followTheGoalCard(new PlaythroughGame(seedPlayedStraightThrough), wholeStoryLimitSeconds, 'brickStreet');
    expectTownhousesWithoutSticking(record, `all chapters, seed ${seedPlayedStraightThrough}`);
  }, realTimeAllowanceMilliseconds);
});
