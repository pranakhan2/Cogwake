// Turns a vehicle's wheels as fast as it rolls: a wheel of radius r covers
// 2πr of track per turn. The world sets the speed from the vehicle's real
// speed, so wheels slow on a climb; they ease to a stop when it halts.

import type { Object3D } from 'three';
import type { Animator } from './Animator';

export class RollingWheels implements Animator {
  /** How fast the vehicle rolls along, in tiles per second. */
  speedTilesPerSecond: number;

  constructor(
    private readonly wheels: readonly { readonly part: Object3D; readonly radius: number }[],
    initialSpeedTilesPerSecond: number,
  ) {
    this.speedTilesPerSecond = initialSpeedTilesPerSecond;
  }

  advance(deltaSeconds: number, activity: number): void {
    const distance = this.speedTilesPerSecond * activity * deltaSeconds;
    // Rolling forward along +z turns a wheel positively about x.
    for (const wheel of this.wheels) wheel.part.rotation.x += distance / wheel.radius;
  }
}
