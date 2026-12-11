// A worker's arms at work on a building site. Hammering, the arm on the
// figure's +x side lifts slowly and comes down in a quick strike while the
// other arm steadies the work; carrying, both arms reach forward to hold a
// load. Strikes are counted so the world can throw a spark when one lands.
// Arms ease between poses, so a worker setting down a load or picking up
// the hammer does not snap.

import { MathUtils } from 'three';
import type { StrideUniforms } from '../people/limbSwingMaterial';
import type { Animator } from './Animator';

export type ArmWork = 'none' | 'hammering' | 'carrying';

const strikesPerSecond = 1.3;
/** Share of each strike spent lifting the hammer; the rest is the quick blow. */
const liftShare = 0.72;
const hammerDownRadians = 0.55;
const hammerUpRadians = 2.1;
const steadyingArmRadians = 0.75;
const carryingArmRadians = 1.15;
/** How quickly arms move between poses, per second. */
const poseEasingRate = 9;

export class WorkingArms implements Animator {
  private work: ArmWork = 'none';
  private strikePhase: number;
  private strikes = 0;
  private hammerArm = 0;
  private otherArm = 0;

  /** `startingPhase` (0 to 1) keeps a crew from hammering in step. */
  constructor(private readonly stride: StrideUniforms, startingPhase: number) {
    this.strikePhase = startingPhase;
  }

  setWork(work: ArmWork): void {
    this.work = work;
  }

  /** How far the hammering arm is raised forward now, in radians. */
  get hammerArmRaisedRadians(): number {
    return this.hammerArm;
  }

  /** Counts up by one each time the hammer lands. */
  get strikesLanded(): number {
    return this.strikes;
  }

  advance(deltaSeconds: number): void {
    const [hammerTarget, otherTarget] = this.targetRaises(deltaSeconds);
    // The blow itself is too quick to ease; everything else glides.
    const isStriking = this.work === 'hammering' && this.strikePhase > liftShare;
    this.hammerArm = isStriking ? hammerTarget : MathUtils.damp(this.hammerArm, hammerTarget, poseEasingRate, deltaSeconds);
    this.otherArm = MathUtils.damp(this.otherArm, otherTarget, poseEasingRate, deltaSeconds);
    this.stride.armsRaisedForwardRadians.value.set(this.hammerArm, this.otherArm);
  }

  private targetRaises(deltaSeconds: number): [number, number] {
    switch (this.work) {
      case 'none':
        return [0, 0];
      case 'carrying':
        return [carryingArmRadians, carryingArmRadians];
      case 'hammering':
        return [this.hammerRaise(deltaSeconds), steadyingArmRadians];
    }
  }

  private hammerRaise(deltaSeconds: number): number {
    this.strikePhase += strikesPerSecond * deltaSeconds;
    if (this.strikePhase >= 1) {
      this.strikePhase -= 1;
      this.strikes += 1;
    }
    if (this.strikePhase < liftShare) {
      const lifted = MathUtils.smoothstep(this.strikePhase / liftShare, 0, 1);
      return MathUtils.lerp(hammerDownRadians, hammerUpRadians, lifted);
    }
    const struck = (this.strikePhase - liftShare) / (1 - liftShare);
    return MathUtils.lerp(hammerUpRadians, hammerDownRadians, struck * struck);
  }
}
