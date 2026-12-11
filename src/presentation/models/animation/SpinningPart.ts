// Turns a part about one of its own axes: gears, wheels, saw blades, sails.
// It spins up as work starts and winds down to a stop when work ends.

import type { Object3D } from 'three';
import type { Animator } from './Animator';

export type SpinAxis = 'x' | 'y' | 'z';

export class SpinningPart implements Animator {
  constructor(
    private readonly part: Object3D,
    private readonly axis: SpinAxis,
    private readonly radiansPerSecondAtFullSpeed: number,
    /** Some machines keep turning slowly while idle (a windmill in the breeze). */
    private readonly idleSpeedFraction = 0,
  ) {}

  advance(deltaSeconds: number, activity: number): void {
    const speedFraction = this.idleSpeedFraction + (1 - this.idleSpeedFraction) * activity;
    this.part.rotation[this.axis] += this.radiansPerSecondAtFullSpeed * speedFraction * deltaSeconds;
  }
}
