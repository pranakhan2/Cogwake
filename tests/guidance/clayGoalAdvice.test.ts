// Ada's advice for chapter 3's goals starts with a harbour by the clay.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { islandIdFor } from '../../src/simulation';
import { startOfChapterThree } from './chapterThreeStart';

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
});
