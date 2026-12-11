// Makes a model's own emissive material breathe like fire: bright and
// restless while the furnace works, a dull ember glow while it rests.

import type { MeshStandardMaterial } from 'three';
import type { Animator } from './Animator';

export class GlowFlicker implements Animator {
  private elapsedSeconds = 0;

  constructor(
    private readonly material: MeshStandardMaterial,
    private readonly idleIntensity: number,
    private readonly workingIntensity: number,
  ) {
    material.emissiveIntensity = idleIntensity;
  }

  advance(deltaSeconds: number, activity: number): void {
    this.elapsedSeconds += deltaSeconds;
    // Two unrelated sine waves read as an irregular flicker without any random numbers.
    const flicker = 0.85 + 0.1 * Math.sin(this.elapsedSeconds * 13.1) + 0.05 * Math.sin(this.elapsedSeconds * 29.7);
    const steadyIntensity = this.idleIntensity + (this.workingIntensity - this.idleIntensity) * activity;
    this.material.emissiveIntensity = steadyIntensity * (1 - activity * (1 - flicker));
  }
}
