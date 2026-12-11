// Follows a moving target point with a critically damped spring, so a figure
// eases into motion when it sets off, glides to a halt when it stops and
// never overshoots. The simulation moves workers at a constant speed that
// starts and stops in an instant; this is what makes them look like they
// have weight. Big jumps (a worker stepping out of a building somewhere
// else) are taken in one go rather than walked.

import { Vector3 } from 'three';

/** Farther than this in one frame is a jump, not a walk. */
const jumpDistanceTiles = 0.6;

export class SmoothFollow {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  private hasPosition = false;

  /** `settleSeconds` is roughly how long the follower takes to catch up with a target that stops. */
  constructor(private readonly settleSeconds: number) {}

  /** Starts afresh at `target`, standing still. */
  jumpTo(target: Vector3): void {
    this.position.copy(target);
    this.velocity.set(0, 0, 0);
    this.hasPosition = true;
  }

  /** Moves towards `target` by one frame and returns the new position. */
  follow(target: Vector3, deltaSeconds: number): Vector3 {
    if (!this.hasPosition || this.position.distanceTo(target) > jumpDistanceTiles) {
      this.jumpTo(target);
      return this.position;
    }
    if (deltaSeconds <= 0) {
      return this.position;
    }
    // The closed-form critically damped spring step (as in "Game Programming Gems 4", 1.10): stable at any frame time.
    const stiffness = 2 / this.settleSeconds;
    const step = stiffness * deltaSeconds;
    const decay = 1 / (1 + step + 0.48 * step * step + 0.235 * step * step * step);
    const offset = this.position.clone().sub(target);
    const pull = this.velocity.clone().addScaledVector(offset, stiffness).multiplyScalar(deltaSeconds);
    this.velocity.addScaledVector(pull, -stiffness).multiplyScalar(decay);
    this.position.copy(target).addScaledVector(offset.add(pull), decay);
    return this.position;
  }

  /** Speed over the ground (ignoring climbing and descending), tiles per second. */
  get groundSpeed(): number {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }
}
