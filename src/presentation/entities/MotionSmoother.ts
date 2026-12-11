// Takes the edge off sudden changes in where a model should be or which way
// it faces. Turning is eased so a train turning round at the end of its
// line, or a worker changing direction, swings rather than snaps; a jump in
// position (wagons closing up at an end stop) glides over a moment instead
// of teleporting. Ordinary smooth motion passes through untouched.

import { Vector3 } from 'three';

/** Fraction of a turn completed per second, roughly; quick enough to keep up with corners. */
const turningRate = 9;
/** Moves longer than this in one frame count as jumps to glide over. */
const jumpThresholdTiles = 0.45;
/** How fast a jump's leftover offset fades, per second. */
const jumpFadeRate = 6;

export class MotionSmoother {
  private yaw: number | null = null;
  private readonly lastTarget = new Vector3();
  private readonly jumpOffset = new Vector3();
  private hasPosition = false;

  /** The position to draw, given where the model should be now. */
  smoothPosition(target: Vector3, deltaSeconds: number): Vector3 {
    if (this.hasPosition && target.distanceTo(this.lastTarget) > jumpThresholdTiles) {
      this.jumpOffset.add(this.lastTarget).sub(target);
    }
    this.hasPosition = true;
    this.lastTarget.copy(target);
    this.jumpOffset.multiplyScalar(Math.exp(-jumpFadeRate * deltaSeconds));
    return target.clone().add(this.jumpOffset);
  }

  /** The yaw to draw, turning the short way round towards `targetYaw`. */
  smoothYaw(targetYaw: number, deltaSeconds: number): number {
    if (this.yaw === null) {
      this.yaw = targetYaw;
      return targetYaw;
    }
    const difference = Math.atan2(Math.sin(targetYaw - this.yaw), Math.cos(targetYaw - this.yaw));
    this.yaw += difference * (1 - Math.exp(-turningRate * deltaSeconds));
    return this.yaw;
  }
}

/** The yaw that turns a model's front (+Z) to face along a map direction. */
export function yawFacing(directionX: number, directionZ: number): number {
  return Math.atan2(directionX, directionZ);
}
