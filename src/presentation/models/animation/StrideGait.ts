// A walk paced by real ground speed. Each stride's length follows from how
// far the legs swing, so the stride rate is the ground speed divided by the
// stride length and the planted foot keeps pace with the ground instead of
// sliding over it. Faster walkers swing their legs further, slower ones take
// shorter steps; starting and stopping ease the swing in and out. The hips
// dip as the legs spread (a leg is a fixed length), which also keeps the
// feet on the ground, and the body leans gently into the walk.

import { MathUtils, type Object3D } from 'three';
import type { StrideUniforms } from '../people/limbSwingMaterial';
import type { Animator } from './Animator';

/** Speed used when nobody says how fast the walker goes (the model viewer): a gentle stroll. */
const strollingSpeedTilesPerSecond = 0.3;
/** At this speed and above the legs swing their furthest. */
const fullStrideSpeedTilesPerSecond = 0.45;
const largestLegSwingRadians = 0.72;
/** Below this the swing is too small to measure a stride by; the walker is all but standing. */
const smallestMeasuredSwingRadians = 0.08;
/** Legs this busy look frantic rather than brisk; faster walkers simply cover more ground per stride. */
const mostStridesPerSecond = 3.2;
/** How quickly the swing grows when setting off and dies away when stopping, per second. */
const swingEasingRate = 7;
const leanIntoWalkRadians = 0.07;
const waddleRadians = 0.05;
const fullTurn = Math.PI * 2;

export class StrideGait implements Animator {
  private stridePhase = 0;
  private legSwing = 0;
  private groundSpeed: number | null = null;

  constructor(
    private readonly body: Object3D,
    private readonly stride: StrideUniforms,
    private readonly legLength: number,
  ) {}

  setGroundSpeed(tilesPerSecond: number): void {
    this.groundSpeed = tilesPerSecond;
  }

  advance(deltaSeconds: number, activity: number): void {
    const speed = this.groundSpeed ?? strollingSpeedTilesPerSecond * activity;
    const wantedSwing = largestLegSwingRadians * MathUtils.smoothstep(speed, 0, fullStrideSpeedTilesPerSecond);
    this.legSwing = MathUtils.damp(this.legSwing, wantedSwing, swingEasingRate, deltaSeconds);
    this.stridePhase = (this.stridePhase + this.stridesPerSecond(speed) * fullTurn * deltaSeconds) % fullTurn;

    this.stride.stridePhase.value = this.stridePhase;
    this.stride.legSwingRadians.value = this.legSwing;
    const legAngle = this.legSwing * Math.sin(this.stridePhase);
    const walking = this.legSwing / largestLegSwingRadians;
    this.body.position.y = -this.legLength * (1 - Math.cos(legAngle));
    this.body.rotation.x = leanIntoWalkRadians * walking;
    this.body.rotation.z = Math.sin(this.stridePhase) * waddleRadians * walking;
  }

  /** One stride is two steps: each foot is planted once and pushed back by twice its swing. */
  private stridesPerSecond(speed: number): number {
    const swing = Math.max(this.legSwing, smallestMeasuredSwingRadians);
    const strideLength = 4 * this.legLength * Math.sin(swing);
    return Math.min(speed / strideLength, mostStridesPerSecond);
  }
}
