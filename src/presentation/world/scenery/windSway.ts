// A gentle breeze for trees and crops, done in the vertex shader so hundreds
// of instances sway for free. Each instance's position sets its phase, so
// neighbours move a little out of step, like real foliage in a breeze.

import type { Material } from 'three';

export interface WindClock {
  readonly windTime: { value: number };
}

/**
 * Returns a copy of `sharedMaterial` that sways. Height above the model's
 * origin squared sets how far a vertex moves, so trunks stay planted and
 * crowns sway. `swayTiles` is the movement at one tile of height.
 */
export function createSwayingMaterial(sharedMaterial: Material, clock: WindClock, swayTiles: number): Material {
  const material = sharedMaterial.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock.windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 swayPhase = instanceMatrix[3].xz;
        #else
          vec2 swayPhase = vec2(0.0);
        #endif
        float gust = sin(windTime * 1.3 + swayPhase.x * 0.7 + swayPhase.y * 0.5) * 0.65
          + sin(windTime * 2.7 + swayPhase.x * 1.9 - swayPhase.y * 1.1) * 0.35;
        float swayReach = ${swayTiles.toFixed(4)} * max(transformed.y, 0.0) * max(transformed.y, 0.0);
        transformed.x += gust * swayReach;
        transformed.z += gust * swayReach * 0.45;`,
      );
  };
  material.customProgramCacheKey = () => `wind-sway-${swayTiles}`;
  return material;
}
