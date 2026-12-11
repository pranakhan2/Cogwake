// Turns a vehicle's wheels as fast as it rolls: a wheel of radius r covers
// 2πr of track per turn. They ease to a stop when the vehicle halts.

import type { Object3D } from 'three';
import type { Animator } from './Animator';

export class RollingWheels implements Animator {
  constructor(
    private readonly wheels: readonly { readonly part: Object3D; readonly radius: number }[],
    private readonly speedUnitsPerSecond: number,
  ) {}

  advance(deltaSeconds: number, activity: number): void {
    const distance = this.speedUnitsPerSecond * activity * deltaSeconds;
    // Rolling forward along +z turns a wheel positively about x.
    for (const wheel of this.wheels) wheel.part.rotation.x += distance / wheel.radius;
  }
}
