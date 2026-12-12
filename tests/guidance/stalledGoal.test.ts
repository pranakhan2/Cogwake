// The goal card's safety net: once the goal has stood still for a good
// while and the card only says to wait (or repeats itself), it names the
// likeliest hitch in how goods move instead; with no hitch, or before the
// goal has stalled, the advice stands.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { waiting } from '../../src/interface/guidance/adviceTones';
import type { Advice } from '../../src/interface/guidance/adviceTypes';
import { adviceUnlessStalled } from '../../src/interface/guidance/stuckGoalAdvice';
import { build, createSmallWorld } from '../helpers/smallWorld';

const waitAdvice = waiting('waitForTrainLoads', 'Choo-choo!');
const stepAdvice: Advice = { id: 'buildFarm', text: 'Build a farm.', tone: 'step', subjectId: null, action: null };
const secondsLater = (seconds: number) => seconds * gameData.simulation.ticksPerSecond;

/** A depot with no room for wood, so not even a long haul fetches it, and a lumber camp holding a cartload far beyond its carts. */
function worldWithGoodsNoCartFetches() {
  const state = createSmallWorld();
  build(state, 'depot', 5, 5, { wood: gameData.buildings.depot.storageCapacityPerResource });
  const camp = build(state, 'lumberCamp', 30, 15, { wood: gameData.roads.carts.loadUnits });
  return { state, camp };
}

describe('the goal card when the goal stalls', () => {
  it('names the producer no cart reaches once the goal has stood still for minutes', () => {
    const { state, camp } = worldWithGoodsNoCartFetches();
    expect(adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice)).toBe(waitAdvice);
    state.tick += secondsLater(200);
    const advice = adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice);
    expect(advice.id).toBe('goalStalled');
    expect(advice.tone).toBe('problem');
    expect(advice.subjectId).toBe(camp.id);
    expect(advice.text).toMatch(/no cart can bring in/);
  });

  it('keeps the advice while the goal is still moving', () => {
    const { state } = worldWithGoodsNoCartFetches();
    adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice);
    state.tick += secondsLater(200);
    expect(adviceUnlessStalled(state, gameData, 'ironHorse', 3, waitAdvice)).toBe(waitAdvice);
  });

  it('keeps fresh advice that is a step to take, even on a stalled goal', () => {
    const { state } = worldWithGoodsNoCartFetches();
    adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice);
    state.tick += secondsLater(200);
    expect(adviceUnlessStalled(state, gameData, 'ironHorse', 2, stepAdvice)).toBe(stepAdvice);
  });

  it('does not call goods stranded while a storehouse fetches them by long haul', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5);
    build(state, 'lumberCamp', 30, 15, { wood: gameData.roads.carts.loadUnits });
    adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice);
    state.tick += secondsLater(200);
    expect(adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice)).toBe(waitAdvice);
  });

  it('keeps the advice when nothing in how goods move looks wrong', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5);
    adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice);
    state.tick += secondsLater(200);
    expect(adviceUnlessStalled(state, gameData, 'ironHorse', 2, waitAdvice)).toBe(waitAdvice);
  });
});
