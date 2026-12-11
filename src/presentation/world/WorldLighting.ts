// The sun and the sky light. The sun casts soft shadows from a single shadow
// map that is refitted every frame to the patch of ground the camera can see,
// so shadows stay crisp at any zoom without a huge texture, and equally soft
// at every zoom.

import {
  DirectionalLight,
  HemisphereLight,
  Matrix4,
  PCFShadowMap,
  Plane,
  Ray,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { atmosphere } from './atmosphere';

/** How far the sun sits from the map's middle; only the direction matters. */
const sunDistance = 80;
/** Deep enough to hold every shadow caster on the map seen from the sun. */
const shadowDepthRange = 260;
/** View rays that miss the ground (above the horizon) are cut off this far away. */
const farthestShadowedDistance = 70;
/** Extra room around the visible ground so things just off screen still cast shadows into view. */
const shadowMarginTiles = 2.5;
/** Tall things standing on the ground still need their shadows caught. */
const tallestShadowCasterHeight = 3;
/**
 * How soft shadow edges are, in tiles on the ground. The shadow map covers
 * more ground the further out the camera is, so the blur is set in texels
 * each frame to keep this width the same at every zoom.
 */
const shadowPenumbraTiles = 0.035;
const sharpestShadowBlurTexels = 1;
const softestShadowBlurTexels = 6;

export class WorldLighting {
  readonly sun: DirectionalLight;
  readonly skyLight: HemisphereLight;
  private readonly groundPlane = new Plane(new Vector3(0, 1, 0), 0);
  private readonly lightView = new Matrix4();

  /**
   * The sun stays put above `mapCentre`; only its shadow window moves. With
   * the light fixed, the window can be snapped to whole texels, which stops
   * shadow edges shimmering as the camera pans.
   */
  constructor(scene: Scene, mapCentre: Vector3) {
    this.sun = new DirectionalLight(atmosphere.sunColour, atmosphere.sunIntensity);
    const sunPosition = mapCentre.clone().addScaledVector(atmosphere.towardsSun, sunDistance);
    this.sun.position.copy(sunPosition);
    this.sun.target.position.copy(mapCentre);
    this.lightView.lookAt(sunPosition, mapCentre, new Vector3(0, 1, 0)).setPosition(sunPosition).invert();
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    // Shadows only dim the sunlight part way, so shaded sides keep their colour
    // and the sky fill gives them a cool tint rather than black.
    this.sun.shadow.intensity = atmosphere.shadowStrength;
    this.skyLight = new HemisphereLight(atmosphere.skyZenithColour, atmosphere.groundBounceColour, atmosphere.ambientSkyIntensity);
    scene.add(this.sun, this.sun.target, this.skyLight);
  }

  configureRenderer(renderer: WebGLRenderer): void {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
  }

  setShadowMapSize(sizePixels: number): void {
    if (this.sun.shadow.mapSize.x === sizePixels) {
      return;
    }
    this.sun.shadow.mapSize.set(sizePixels, sizePixels);
    // The old map has the wrong size; Three.js makes a new one on the next render.
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  /** Fits the shadow camera around the ground the view camera sees. */
  fitShadowsToView(camera: PerspectiveCamera): void {
    const groundCorners = this.visibleGroundCorners(camera);
    let minimum = new Vector2(Infinity, Infinity);
    let maximum = new Vector2(-Infinity, -Infinity);
    for (const corner of groundCorners) {
      for (const height of [0, tallestShadowCasterHeight]) {
        const inLightSpace = corner.clone().setY(height).applyMatrix4(this.lightView);
        minimum = minimum.min(new Vector2(inLightSpace.x, inLightSpace.y));
        maximum = maximum.max(new Vector2(inLightSpace.x, inLightSpace.y));
      }
    }
    const shadowCamera = this.sun.shadow.camera;
    const halfSize = Math.max(maximum.x - minimum.x, maximum.y - minimum.y) / 2 + shadowMarginTiles;
    const middle = minimum.clone().add(maximum).multiplyScalar(0.5);
    const texelSize = (halfSize * 2) / this.sun.shadow.mapSize.x;
    this.sun.shadow.radius = Math.min(Math.max(shadowPenumbraTiles / texelSize, sharpestShadowBlurTexels), softestShadowBlurTexels);
    middle.set(Math.round(middle.x / texelSize) * texelSize, Math.round(middle.y / texelSize) * texelSize);
    shadowCamera.left = middle.x - halfSize;
    shadowCamera.right = middle.x + halfSize;
    shadowCamera.bottom = middle.y - halfSize;
    shadowCamera.top = middle.y + halfSize;
    shadowCamera.near = 1;
    shadowCamera.far = shadowDepthRange;
    shadowCamera.updateProjectionMatrix();
  }

  private visibleGroundCorners(camera: PerspectiveCamera): Vector3[] {
    const screenCorners = [new Vector2(-1, -1), new Vector2(1, -1), new Vector2(1, 1), new Vector2(-1, 1)];
    return screenCorners.map((screenCorner) => {
      const ray = new Ray(camera.position.clone());
      const pointOnScreen = new Vector3(screenCorner.x, screenCorner.y, 0.5).unproject(camera);
      ray.direction.copy(pointOnScreen.sub(camera.position).normalize());
      const hit = ray.intersectPlane(this.groundPlane, new Vector3());
      const distance = hit === null ? Infinity : hit.distanceTo(camera.position);
      if (hit !== null && distance <= farthestShadowedDistance) {
        return hit;
      }
      const flatDirection = ray.direction.clone().setY(0).normalize();
      return camera.position.clone().setY(0).addScaledVector(flatDirection, farthestShadowedDistance);
    });
  }
}
