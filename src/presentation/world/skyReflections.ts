// A blurred image of the sky for metals to reflect. Brass and copper look dull
// without something bright to mirror, so the scene's environment map is made
// from the same sky gradient, warm low sun and ground bounce as the world.

import {
  BackSide,
  BufferAttribute,
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { atmosphere } from './atmosphere';

const skySphereRadius = 10;
const sunDiscRadius = 1.4;
/** How far the sun disc sits from the centre, inside the sky sphere. */
const sunDiscDistance = 8;
/** The sun disc is drawn brighter than white so metals catch a real highlight. */
const sunDiscBrightness = 6;
/** Slight blur of the sky before filtering, in radians, to avoid speckled highlights. */
const skyBlurRadians = 0.04;

/** How quickly the reflection turns from horizon haze to ground below the horizon. */
const groundBlendSharpness = 4;
/** Below 1 keeps the pale horizon band narrow, as in the visible sky dome. */
const zenithBlendExponent = 0.55;

/** Below the horizon the world reflects the warm ground; above, the sky gradient. */
function skyColourAt(upness: number): Color {
  if (upness < 0) {
    return atmosphere.skyHorizonColour.clone().lerp(atmosphere.groundBounceColour, Math.min(-upness * groundBlendSharpness, 1));
  }
  return atmosphere.skyHorizonColour.clone().lerp(atmosphere.skyZenithColour, Math.pow(upness, zenithBlendExponent));
}

function createSkySphere(): Mesh {
  const geometry = new SphereGeometry(skySphereRadius, 32, 16);
  const positions = geometry.getAttribute('position');
  const colours = new Float32Array(positions.count * 3);
  for (let index = 0; index < positions.count; index += 1) {
    skyColourAt(positions.getY(index) / skySphereRadius).toArray(colours, index * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide }));
}

function createSunDisc(): Mesh {
  const colour = atmosphere.sunColour.clone().multiplyScalar(sunDiscBrightness);
  const sun = new Mesh(new SphereGeometry(sunDiscRadius, 16, 8), new MeshBasicMaterial({ color: colour }));
  sun.position.copy(atmosphere.towardsSun).multiplyScalar(sunDiscDistance);
  return sun;
}

/** Renders the sky into a prefiltered environment map; the caller owns (and disposes) the texture. */
export function createSkyReflections(renderer: WebGLRenderer): Texture {
  const skyScene = new Scene();
  skyScene.add(createSkySphere(), createSunDisc());
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(skyScene, skyBlurRadians);
  generator.dispose();
  skyScene.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose();
      (object.material as MeshBasicMaterial).dispose();
    }
  });
  return target.texture;
}
