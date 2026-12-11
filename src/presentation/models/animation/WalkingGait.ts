// A cheerful walk for a single-mesh figure: each step lifts the body a
// little and rocks it from foot to foot, with a slight forward lean. When
// the walker stops, the figure settles upright.

import type { Object3D } from 'three';
import type { Animator } from './Animator';

const stepsPerSecond = 4;
const bobHeight = 0.012;
const waddleRadians = 0.13;
const leanRadians = 0.08;

export class WalkingGait implements Animator {
  private stridePhase = 0;

  constructor(private readonly body: Object3D) {}

  advance(deltaSeconds: number, activity: number): void {
    this.stridePhase += deltaSeconds * stepsPerSecond * Math.PI * activity;
    // One full sine period is two steps: a sway to each foot, with a bob on each.
    const sway = Math.sin(this.stridePhase);
    this.body.position.y = Math.abs(sway) * bobHeight * activity;
    this.body.rotation.z = sway * waddleRadians * activity;
    this.body.rotation.x = leanRadians * activity;
  }
}
