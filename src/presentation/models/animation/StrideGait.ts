// A worker's walk, paced by real ground speed (see walkCycle, shared with the
// cart pushers): the stride keeps pace with the ground so the planted foot
// does not slide, faster walkers take longer steps, and starting and
// stopping ease the swing in and out. The hips dip as the legs spread and
// the body leans gently into the walk.

import type { Object3D } from 'three';
import type { StrideUniforms } from '../people/limbSwingMaterial';
import type { Animator } from './Animator';
import { advanceWalk, hipDip, walkingEffort, type WalkState } from './walkCycle';

/** Speed used when nobody says how fast the walker goes (the model viewer): a gentle stroll. */
const strollingSpeedTilesPerSecond = 0.3;
const leanIntoWalkRadians = 0.07;
const waddleRadians = 0.05;

export class StrideGait implements Animator {
  private readonly walk: WalkState = { stridePhase: 0, legSwing: 0 };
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
    advanceWalk(this.walk, speed, this.legLength, deltaSeconds);
    this.stride.stridePhase.value = this.walk.stridePhase;
    this.stride.legSwingRadians.value = this.walk.legSwing;
    const effort = walkingEffort(this.walk);
    this.body.position.y = -hipDip(this.walk, this.legLength);
    this.body.rotation.x = leanIntoWalkRadians * effort;
    this.body.rotation.z = Math.sin(this.walk.stridePhase) * waddleRadians * effort;
  }
}
