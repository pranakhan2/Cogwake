// Moves a clock's hand on a step at a time, a tick a second, with a small
// overshoot that springs back, so that it can be seen to tick. The hand turns
// clockwise for whoever faces the dial, about its own z axis.

import type { Object3D } from 'three';
import type { Animator } from './Animator';

/** The part of each second the hand spends moving; then it stands still. */
const stepShare = 0.22;
/** How far past its mark it goes, as a share of the step. */
const overshoot = 0.35;

export class TickingHand implements Animator {
  private elapsedSeconds = 0;
  private readonly restAngle: number;

  constructor(
    private readonly hand: Object3D,
    private readonly ticksPerTurn: number,
  ) {
    this.restAngle = hand.rotation.z;
  }

  advance(deltaSeconds: number, activity: number): void {
    this.elapsedSeconds = (this.elapsedSeconds + deltaSeconds * activity) % this.ticksPerTurn;
    const ticks = Math.floor(this.elapsedSeconds);
    const share = Math.min(1, (this.elapsedSeconds - ticks) / stepShare);
    const stepTaken = share + overshoot * Math.sin(share * Math.PI) * share;
    this.hand.rotation.z = this.restAngle - ((ticks + stepTaken) / this.ticksPerTurn) * Math.PI * 2;
  }
}
