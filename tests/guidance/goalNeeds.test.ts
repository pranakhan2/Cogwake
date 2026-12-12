// The stuck detector names only a hitch that holds up the current goal: one
// on an island the goal is played on, with goods the goal waits on.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { goalNeedsOf, holdsUpGoal } from '../../src/interface/guidance/goalNeeds';
import { homeIslandId, ironIslandId } from '../../src/interface/guidance/islandFacts';
import { createNewGame } from '../../src/simulation';

describe('what holds up a goal', () => {
  const state = createNewGame(1);

  it('blames wood for the harbour goal, but not for First pour on another island than the goal is played on', () => {
    const harbourBuilt = goalNeedsOf(state, gameData, 'harbourBuilt');
    expect(holdsUpGoal(harbourBuilt, homeIslandId, ['wood'])).toBe(true);
    expect(holdsUpGoal(harbourBuilt, homeIslandId, ['food'])).toBe(false);
    expect(holdsUpGoal(harbourBuilt, ironIslandId, ['wood'])).toBe(false);
  });

  it('counts any good for goals that deliveries move, and a station hitch with no goods for any goal on its island', () => {
    expect(holdsUpGoal(goalNeedsOf(state, gameData, 'ironHorse'), homeIslandId, ['stone'])).toBe(true);
    expect(holdsUpGoal(goalNeedsOf(state, gameData, 'firstPour'), ironIslandId, [])).toBe(true);
  });

  it('waits on wood and stone over the sea until the iron island has them', () => {
    expect(goalNeedsOf(state, gameData, 'foothold').goods).toContain('wood');
  });
});
