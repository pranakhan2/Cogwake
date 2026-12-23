// A net worked from a derrick: it sinks out of sight, soaks a moment, comes
// up slowly full of fish and hangs dripping before going down again. The
// winch turns one way while the net rises and the other while it sinks.
// When work stops the net is left hanging where it is.

import { MathUtils, type Object3D } from 'three';
import type { Animator } from './Animator';

export interface HaulingNetOptions {
  readonly net: Object3D;
  /** Turns about its own x axis as the rope runs. */
  readonly winch: Object3D;
  /** Heights of the net's hanging point, below the waterline and up at the derrick's head. */
  readonly loweredHeight: number;
  readonly raisedHeight: number;
  readonly secondsPerHaul: number;
}

/** Shares of a haul spent going down, soaking and coming up; the rest it hangs. */
const loweringShare = 0.2;
const soakingShare = 0.2;
const raisingShare = 0.4;
/** The winch turns this far for each unit the net moves. */
const winchRadiansPerUnit = 28;

export class HaulingNet implements Animator {
  private elapsedSeconds = 0;
  private readonly winchRestAngle: number;

  constructor(private readonly options: HaulingNetOptions) {
    this.winchRestAngle = options.winch.rotation.x;
    options.net.position.y = options.raisedHeight;
  }

  advance(deltaSeconds: number, activity: number): void {
    const { net, winch, loweredHeight, raisedHeight, secondsPerHaul } = this.options;
    this.elapsedSeconds += deltaSeconds * activity;
    const share = (this.elapsedSeconds / secondsPerHaul) % 1;
    net.position.y = MathUtils.lerp(loweredHeight, raisedHeight, raisedShareAt(share));
    winch.rotation.x = this.winchRestAngle + (raisedHeight - net.position.y) * winchRadiansPerUnit;
  }
}

/** How high the net is, 0 sunk to 1 raised, at this share of a haul. */
function raisedShareAt(share: number): number {
  const soakingFrom = loweringShare;
  const raisingFrom = soakingFrom + soakingShare;
  if (share < raisingFrom) {
    return 1 - MathUtils.smoothstep(share, 0, soakingFrom);
  }
  return MathUtils.smoothstep(share, raisingFrom, raisingFrom + raisingShare);
}
