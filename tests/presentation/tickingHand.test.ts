// The town clock's hands: they stand still, step on once a second, and come
// round to where they began.

import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { TickingHand } from '../../src/presentation/models/animation/TickingHand';

const ticksPerTurn = 60;
const step = (Math.PI * 2) / ticksPerTurn;

describe('a ticking clock hand', () => {
  it('stands still between ticks and moves clockwise by one step a second', () => {
    const hand = new Object3D();
    const ticking = new TickingHand(hand, ticksPerTurn);
    ticking.advance(0.5, 1);
    expect(hand.rotation.z).toBeCloseTo(-step);
    ticking.advance(0.4, 1);
    expect(hand.rotation.z).toBeCloseTo(-step);
    ticking.advance(0.6, 1);
    expect(hand.rotation.z).toBeCloseTo(-2 * step);
  });

  it('stops while the clock is not working', () => {
    const hand = new Object3D();
    const ticking = new TickingHand(hand, ticksPerTurn);
    ticking.advance(0.5, 1);
    ticking.advance(5, 0);
    expect(hand.rotation.z).toBeCloseTo(-step);
  });
});
