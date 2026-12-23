// The light of an aether crystal: a pale blue material that shines of itself,
// and a soft halo round it that fades away to nothing. Made for one model at
// a time, since each breathes to itself (BreathingGlow).

import { AdditiveBlending, DataTexture, LinearFilter, MeshStandardMaterial, RGBAFormat, Sprite, SpriteMaterial } from 'three';
import { BreathingGlow } from '../animation/BreathingGlow';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';

export interface AetherLight {
  /** For the parts that are lit: the crystal itself, a dial before it. */
  readonly litMaterial: MeshStandardMaterial;
  readonly haloMaterial: SpriteMaterial;
  readonly glow: BreathingGlow;
}

const lightIntensity = 1.1;
const haloOpacity = 0.75;
const haloTexturePixels = 64;
/** How quickly the halo falls away from its middle: higher keeps more of it near the crystal. */
const haloFalloff = 1.8;

/** One picture for every halo. */
let haloTexture: DataTexture | null = null;

export function createAetherLight(): AetherLight {
  haloTexture ??= createHaloTexture();
  const litMaterial = new MeshStandardMaterial({ color: palette.aether, emissive: palette.aether, roughness: 0.35, flatShading: true });
  const haloMaterial = new SpriteMaterial({ map: haloTexture, color: palette.aether, transparent: true, blending: AdditiveBlending, depthWrite: false });
  return { litMaterial, haloMaterial, glow: new BreathingGlow(litMaterial, lightIntensity, haloMaterial, haloOpacity) };
}

export function createAetherHalo(light: AetherLight, at: Vec3, radius: number): Sprite {
  const halo = new Sprite(light.haloMaterial);
  halo.name = 'aether halo';
  halo.position.set(...at);
  halo.scale.setScalar(radius * 2);
  // Light is not a thing to tap: what lies behind it is.
  halo.raycast = () => undefined;
  return halo;
}

/** White, clear at the rim and fullest in the middle. */
function createHaloTexture(): DataTexture {
  const bytes = new Uint8Array(haloTexturePixels * haloTexturePixels * 4).fill(255);
  const middle = (haloTexturePixels - 1) / 2;
  for (let row = 0; row < haloTexturePixels; row += 1) {
    for (let column = 0; column < haloTexturePixels; column += 1) {
      const fromMiddle = Math.min(1, Math.hypot(column - middle, row - middle) / middle);
      bytes[(row * haloTexturePixels + column) * 4 + 3] = Math.round(255 * (1 - fromMiddle) ** haloFalloff);
    }
  }
  const texture = new DataTexture(bytes, haloTexturePixels, haloTexturePixels, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
