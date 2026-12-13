// How one cart's pusher is moving: the same walk as every worker (see
// walkCycle), paced by how fast the cart really covers the ground, plus the
// lean into the handles (more with a load, more again uphill, upright and
// breathing while standing) and the wheels turning by the distance rolled.
// A new load eases onto the barrow while the pusher straightens to take it.
// Every cart starts at its own point of the stride so they never march in step.

import { MathUtils } from 'three';
import { advanceWalk, walkingEffort, type WalkState } from '../../models/animation/walkCycle';
import { cartPusherLegLength, cartWheelRadius } from '../../models/vehicles/handCart';

/** How quickly the measured speed is smoothed, per second; ticks and frames rarely line up. */
const speedSmoothingRate = 8;
const leanEasingRate = 5;
const loadEasingRate = 4;
/** Standing between trips the pusher straightens up from the handles. */
const standingLeanRadians = -0.12;
const walkingLeanRadians = 0.06;
const loadedLeanRadians = 0.06;
/** Extra lean per unit of slope (height over distance) uphill, and back on the way down. */
const leanPerSlope = 0.6;
const steepestLeanFromSlopeRadians = 0.15;
const breathingLeanRadians = 0.015;
const breathsPerSecond = 0.35;
/** How far the pusher straightens while a load is put aboard. */
const takingTheLoadRadians = 0.1;
const fullTurn = Math.PI * 2;

/** What a cart is doing this frame, as the world sees it. */
export interface CartGaitInput {
  /** Tiles the cart has covered since the last frame. */
  readonly distanceTiles: number;
  readonly isLoaded: boolean;
  /** Rise over run along the cart's heading: positive uphill. */
  readonly slope: number;
}

/**
 * The fastest the wheels are drawn turning, in radians per second: about one
 * turn a second. A true-to-scale wheel this small would spin several times a
 * second, and its cross of spokes, which looks the same every quarter turn,
 * would then seem to flip or run backwards between one drawn frame and the next.
 */
export const fastestDrawnWheelTurnRate = 6;

/** How far the wheels turn for a cart that rolled `distanceTiles` in `deltaSeconds`: true to scale until it would blur. */
function drawnWheelTurn(distanceTiles: number, deltaSeconds: number): number {
  return Math.min(distanceTiles / cartWheelRadius, fastestDrawnWheelTurnRate * deltaSeconds);
}

export class CartGait {
  readonly walk: WalkState;
  groundSpeed = 0;
  lean = standingLeanRadians;
  /** Total turn of the wheels, in radians, since the cart came into view. */
  wheelAngle: number;
  /** 0 empty, 1 the load sits fully on the barrow. */
  loadShown = 0;
  private breathPhase: number;

  constructor(seedFraction: number) {
    this.walk = { stridePhase: seedFraction * fullTurn, legSwing: 0 };
    this.wheelAngle = seedFraction * fullTurn * 3;
    this.breathPhase = seedFraction * fullTurn;
  }

  advance(input: CartGaitInput, deltaSeconds: number): void {
    if (deltaSeconds <= 0) {
      return;
    }
    this.groundSpeed = MathUtils.damp(this.groundSpeed, input.distanceTiles / deltaSeconds, speedSmoothingRate, deltaSeconds);
    advanceWalk(this.walk, this.groundSpeed, cartPusherLegLength, deltaSeconds);
    this.wheelAngle += drawnWheelTurn(input.distanceTiles, deltaSeconds);
    this.loadShown = MathUtils.damp(this.loadShown, input.isLoaded ? 1 : 0, loadEasingRate, deltaSeconds);
    this.breathPhase = (this.breathPhase + breathsPerSecond * fullTurn * deltaSeconds) % fullTurn;
    this.lean = MathUtils.damp(this.lean, this.wantedLean(input), leanEasingRate, deltaSeconds);
  }

  /** Writes [stride phase, leg swing, extra lean, wheel angle] for the shader. */
  writePose(poses: Float32Array, index: number): void {
    poses[index * 4] = this.walk.stridePhase;
    poses[index * 4 + 1] = this.walk.legSwing;
    poses[index * 4 + 2] = this.lean;
    poses[index * 4 + 3] = this.wheelAngle % fullTurn;
  }

  private wantedLean(input: CartGaitInput): number {
    const effort = Math.min(walkingEffort(this.walk), 1);
    const fromSlope = MathUtils.clamp(input.slope * leanPerSlope, -steepestLeanFromSlopeRadians, steepestLeanFromSlopeRadians);
    const pushing = walkingLeanRadians + (input.isLoaded ? loadedLeanRadians : 0) + fromSlope;
    const breathing = Math.sin(this.breathPhase) * breathingLeanRadians * (1 - effort);
    // Straightening to take the load: most in the middle of it settling aboard.
    const takingTheLoad = takingTheLoadRadians * 4 * this.loadShown * (1 - this.loadShown) * (input.isLoaded ? 1 : 0);
    return MathUtils.lerp(standingLeanRadians, pushing, effort) + breathing - takingTheLoad;
  }
}
