// The guide's face follows what she says (docs/GAME_DESIGN.md, "Voice"):
// a knowing smirk for a step or a wait, a thoughtful look for a hitch or
// something stuck, and a delighted laugh for a goal just reached or praise.

import { describe, expect, it } from 'vitest';
import { guideExpressionFor } from '../../src/interface/guide/guideExpression';

describe('the guide expression for her advice', () => {
  it('is her knowing smirk for a step to take', () => {
    expect(guideExpressionFor({ id: 'buildLumberCamp', tone: 'step' }, false)).toBe('smirk');
  });

  it('is her knowing smirk while the player only has to wait', () => {
    expect(guideExpressionFor({ id: 'waitForTrainLoads', tone: 'waiting' }, false)).toBe('smirk');
  });

  it('is thoughtful for a hitch to fix', () => {
    expect(guideExpressionFor({ id: 'goodsNotCollected', tone: 'problem' }, false)).toBe('thinking');
  });

  it('is thoughtful when the goal has stalled', () => {
    expect(guideExpressionFor({ id: 'goalStalled', tone: 'problem' }, false)).toBe('thinking');
  });

  it('is thoughtful for a wait that will not end on its own', () => {
    expect(guideExpressionFor({ id: 'settlersHeldBack', tone: 'waiting' }, false)).toBe('thinking');
  });

  it('is a delighted laugh just after a goal is reached, whatever the advice', () => {
    expect(guideExpressionFor({ id: 'buildLumberCamp', tone: 'step' }, true)).toBe('laugh');
    expect(guideExpressionFor({ id: 'goodsNotCollected', tone: 'problem' }, true)).toBe('laugh');
  });

  it('is a delighted laugh once every goal is reached', () => {
    expect(guideExpressionFor({ id: 'allGoalsReached', tone: 'waiting' }, false)).toBe('laugh');
  });
});
