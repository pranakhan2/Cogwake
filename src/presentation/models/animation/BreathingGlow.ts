// An aether light: steady by day and by night, whatever the lamps in the
// windows do, swelling and sinking so slowly that it is felt more than seen.
// The lit part brightens with its halo.

import type { MeshStandardMaterial, SpriteMaterial } from 'three';
import type { Animator } from './Animator';

/** Share of its light the glow gains and loses with each breath. */
const breathDepth = 0.18;
const secondsPerBreath = 5;

export class BreathingGlow implements Animator {
  private elapsedSeconds = 0;

  constructor(
    private readonly light: MeshStandardMaterial,
    private readonly lightIntensity: number,
    private readonly halo: SpriteMaterial,
    private readonly haloOpacity: number,
  ) {
    this.shine(1);
  }

  advance(deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    this.shine(1 + breathDepth * Math.sin((this.elapsedSeconds / secondsPerBreath) * Math.PI * 2));
  }

  private shine(strength: number): void {
    this.light.emissiveIntensity = this.lightIntensity * strength;
    this.halo.opacity = this.haloOpacity * strength;
  }
}
