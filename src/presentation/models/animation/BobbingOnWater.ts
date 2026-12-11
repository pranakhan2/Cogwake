// Rocks a floating model gently on the swell, moored or under way. Three
// unrelated slow waves give a roll, a pitch and a heave that never repeat
// in an obvious rhythm.

import type { Object3D } from 'three';
import type { Animator } from './Animator';

export class BobbingOnWater implements Animator {
  private elapsedSeconds = 0;

  constructor(
    private readonly hull: Object3D,
    private readonly rollRadians: number,
    private readonly heaveHeight: number,
  ) {}

  advance(deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    const time = this.elapsedSeconds;
    this.hull.rotation.z = Math.sin(time * 0.9) * this.rollRadians;
    this.hull.rotation.x = Math.sin(time * 0.63 + 1.3) * this.rollRadians * 0.5;
    this.hull.position.y = Math.sin(time * 1.17 + 0.4) * this.heaveHeight;
  }
}
