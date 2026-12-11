// Rocks a part back and forth about one axis: a crane jib slewing over the
// quay, a derrick boom, a hammer. The swing settles to rest when work ends.

import type { Object3D } from 'three';
import type { Animator } from './Animator';
import type { SpinAxis } from './SpinningPart';

export class SwingingPart implements Animator {
  private elapsedSeconds = 0;
  private readonly restAngle: number;

  constructor(
    private readonly part: Object3D,
    private readonly axis: SpinAxis,
    private readonly swingRadians: number,
    private readonly secondsPerSwing: number,
  ) {
    this.restAngle = part.rotation[axis];
  }

  advance(deltaSeconds: number, activity: number): void {
    this.elapsedSeconds += deltaSeconds * activity;
    const phase = (this.elapsedSeconds / this.secondsPerSwing) * Math.PI * 2;
    this.part.rotation[this.axis] = this.restAngle + Math.sin(phase) * this.swingRadians * activity;
  }
}
