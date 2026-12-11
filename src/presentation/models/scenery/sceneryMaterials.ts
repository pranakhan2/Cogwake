// The two materials all instanced scenery shares: a still one for rocks and
// ore, and one whose vertices lean in the wind, for trees and crops. The
// sway is done on the graphics card, so hundreds of trees cost nothing per
// frame on the CPU; each instance takes its own phase from where it stands.

import { MeshStandardMaterial } from 'three';

/** Rocks, outcrops: soft, rough and flat-shaded like the buildings. */
export const stillSceneryMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
  flatShading: true,
});

const windTime = { value: 0 };
/** How far a point one unit above the ground leans at the height of a gust. */
const swayAtUnitHeight = 0.035;

/** Trees and crops: the higher a vertex, the further it leans with the breeze. */
export const swayingSceneryMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.88,
  metalness: 0,
  flatShading: true,
});

swayingSceneryMaterial.onBeforeCompile = (shader) => {
  shader.uniforms['windTime'] = windTime;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nuniform float windTime;`)
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float swayHeight = max(transformed.y, 0.0);
      vec2 swayOrigin = vec2(0.0);
      #ifdef USE_INSTANCING
        swayOrigin = instanceMatrix[3].xz;
      #endif
      float swayPhase = windTime * 1.7 + dot(swayOrigin, vec2(0.9, 0.6));
      float gust = 0.65 + 0.35 * sin(windTime * 0.37 + swayOrigin.x * 0.2);
      float sway = swayHeight * swayHeight * ${swayAtUnitHeight.toFixed(3)} * gust;
      transformed.x += sin(swayPhase) * sway;
      transformed.z += cos(swayPhase * 0.83) * sway * 0.5;`,
    );
};

/** Moves the breeze along; call once per frame from the world. */
export function advanceSceneryWind(deltaSeconds: number): void {
  windTime.value += deltaSeconds;
}
