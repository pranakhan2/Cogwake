// Ada's advice for chapter 3's goals: a harbour by the clay first; and where
// the diggers need a second cottage, the wood for it is asked for once, not
// put on and taken off the ship by turns, and if a river keeps that wood from
// the harbour Ada says so instead of waiting for the ship.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { islandIdFor } from '../../src/simulation';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterThree } from './chapterThreeStart';
import { followTheGoalCard } from './guidedPlayer';

/**
 * On this seed the clay lies beyond a walk of the first cottage, and in this
 * start a river with no bridge parts the depot, with home's wood, from the harbour.
 */
const seedWithFarDiggings = 2;
const secondsUntilTheHarbourRunsOut = 8 * 60;
/** Everything at first, then what is short, then grain, then wood for the cottage, with one over. */
const mostChangesOfLoad = 6;

describe("advice for chapter 3's goals", () => {
  it('starts with a harbour on the shoals', () => {
    const state = startOfChapterThree(1);
    const advice = adviseOnCurrentGoal(state, gameData);
    expect(advice.id).toBe('buildHarbourOverseas');
    if (advice.action?.kind !== 'build') {
      throw new Error('expected a building to be suggested');
    }
    expect(advice.action.islandId).toBe(islandIdFor('clay'));
    expect(suggestedSites(state, gameData, advice.action).length).toBeGreaterThan(0);
  });

  it('asks once for the wood for a second cottage, and says so when none can reach the harbour', () => {
    const game = new PlaythroughGame(seedWithFarDiggings, startOfChapterThree(seedWithFarDiggings));
    const story = followTheGoalCard(game, secondsUntilTheHarbourRunsOut, 'clayHome').log;
    const changesOfLoad = story.filter((line) => line.includes(': loaded '));
    expect(changesOfLoad.length, story.join('\n')).toBeLessThanOrEqual(mostChangesOfLoad);
    const advice = adviseOnCurrentGoal(game.state, gameData);
    expect(advice.id, story.join('\n')).toBe('homeHarbourCutOff');
    expect(advice.text).toMatch(/wood/);
  });
});
