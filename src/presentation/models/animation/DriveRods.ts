// A locomotive's coupling rods: each point of a rod follows its crank pin
// round in a circle as the wheels turn, so the whole rod moves without
// rotating. Kept in step with the driving wheels it is coupled to.

import type { Object3D } from 'three';
import type { Animator } from './Animator';

export class DriveRods implements Animator {
  private readonly restY: number;
  private readonly restZ: number;

  constructor(
    private readonly rods: Object3D,
    /** A driving wheel; the rods follow its turning. */
    private readonly drivingWheel: Object3D,
    private readonly crankRadius: number,
  ) {
    this.restY = rods.position.y;
    this.restZ = rods.position.z;
  }

  advance(): void {
    // Wheels turn about x; the crank pin starts straight above the axle and is carried round with the wheel.
    const angle = this.drivingWheel.rotation.x;
    this.rods.position.y = this.restY + Math.cos(angle) * this.crankRadius;
    this.rods.position.z = this.restZ + Math.sin(angle) * this.crankRadius;
  }
}
