// A small brass cog floating over each construction site, its inner track
// filling clockwise from the top as the work goes on, so the player can see
// at a glance how far along every site is. Each always faces the camera and
// grows a little as the camera pulls back, so it stays readable from the
// default view and further out. Every ring is an instance of one quad drawn
// by one shader: all rings together are one draw call.

import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { palette } from '../../models/materials';

/** Diameter of a ring, in tiles, with the camera at its starting distance. */
const ringDiameterTiles = 0.34;
/** Rings keep roughly the same size on screen as the camera moves, between these limits. */
const startingCameraDistanceTiles = 10;
const smallestDistanceGrowth = 0.6;
const largestDistanceGrowth = 3;
const startingCapacity = 16;

const ringVertexShader = /* glsl */ `
attribute vec2 progressAndOpacity;
varying vec2 offsetFromCentre;
varying float progress;
varying float opacity;
void main() {
  // Billboard: the quad is laid out in view space around the instance's centre, so it always faces the camera.
  vec4 centre = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float diameter = length(instanceMatrix[0].xyz);
  centre.xy += position.xy * diameter;
  gl_Position = projectionMatrix * centre;
  offsetFromCentre = position.xy * 2.0;
  progress = progressAndOpacity.x;
  opacity = progressAndOpacity.y;
}
`;

const ringFragmentShader = /* glsl */ `
uniform vec3 brass;
uniform vec3 gaslight;
uniform vec3 ironDark;
varying vec2 offsetFromCentre;
varying float progress;
varying float opacity;

float inside(float edge, float distance, float softness) {
  return 1.0 - smoothstep(edge - softness, edge + softness, distance);
}

void main() {
  float distance = length(offsetFromCentre);
  float softness = fwidth(distance) * 0.8;
  // Clockwise from twelve o'clock, 0 to 1 around the ring.
  float around = fract(atan(offsetFromCentre.x, offsetFromCentre.y) / 6.2831853 + 1.0);
  float teeth = step(0.5, fract(around * 12.0));
  float cogEdge = mix(0.86, 0.98, teeth);
  float cog = inside(cogEdge, distance, softness);
  float track = inside(0.76, distance, softness) * (1.0 - inside(0.38, distance, softness));
  float axle = inside(0.13, distance, softness);
  float filled = step(around, progress);

  // A brass cog whose dark slot fills with gaslight; the dark rim and axle make it read on grass, water and roofs alike.
  vec3 colour = brass;
  colour = mix(colour, mix(ironDark, gaslight, filled), track);
  colour = mix(colour, ironDark, axle);
  float rim = inside(0.8, distance, softness) * (1.0 - inside(0.76, distance, softness))
            + inside(0.38, distance, softness) * (1.0 - inside(0.34, distance, softness));
  colour = mix(colour, ironDark * 0.8, clamp(rim, 0.0, 1.0) * 0.85);
  float alpha = cog * opacity;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(colour, alpha);
  #include <colorspace_fragment>
}
`;

export class ProgressRings {
  readonly mesh: InstancedMesh;
  private readonly geometry = new PlaneGeometry(1, 1);
  private readonly material = new ShaderMaterial({
    vertexShader: ringVertexShader,
    fragmentShader: ringFragmentShader,
    uniforms: {
      brass: { value: palette.brass },
      gaslight: { value: palette.gaslight },
      ironDark: { value: palette.ironDark },
    },
    transparent: true,
    depthWrite: false,
  });
  private progressAndOpacity: InstancedBufferAttribute;
  private shown = 0;
  private distanceGrowth = 1;
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly size = new Vector3();
  private readonly noTurn = new Quaternion();

  constructor() {
    this.mesh = new InstancedMesh(this.geometry, this.material, startingCapacity);
    this.progressAndOpacity = this.createProgressAttribute(startingCapacity);
    this.mesh.name = 'construction progress rings';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.count = 0;
  }

  /** Grows the rings as the camera pulls back and shrinks them as it closes in, so they stay readable without crowding. */
  setCameraDistance(distanceTiles: number): void {
    this.distanceGrowth = Math.min(Math.max(distanceTiles / startingCameraDistanceTiles, smallestDistanceGrowth), largestDistanceGrowth);
  }

  /** How wide a ring is drawn now, in tiles, for the camera's distance. */
  get diameterTiles(): number {
    return ringDiameterTiles * this.distanceGrowth;
  }

  clear(): void {
    this.shown = 0;
  }

  /**
   * Shows a ring standing on this point (its lower edge), `progress` (0 to 1)
   * of it filled. A finished site's ring fades out (`opacity` falling to 0)
   * and swells a little as it goes, a small farewell flourish.
   */
  add(x: number, y: number, z: number, progress: number, opacity: number): void {
    if (this.shown >= this.mesh.instanceMatrix.count) {
      return;
    }
    const farewellSwell = 1 + (1 - opacity) * 0.45;
    const diameter = this.diameterTiles * farewellSwell;
    // The ring's lower edge stays the same height above the scaffolding, whatever its size.
    this.position.set(x, y + diameter * 0.5, z);
    this.matrix.compose(this.position, this.noTurn, this.size.setScalar(diameter));
    this.mesh.setMatrixAt(this.shown, this.matrix);
    this.progressAndOpacity.setXY(this.shown, progress, opacity);
    this.shown += 1;
  }

  finish(): void {
    this.mesh.count = this.shown;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.progressAndOpacity.needsUpdate = true;
  }

  /** Makes room for at least `count` rings. Call outside the clear/add/finish sequence. */
  ensureCapacity(count: number): void {
    if (count <= this.mesh.instanceMatrix.count) {
      return;
    }
    const capacity = Math.max(count, this.mesh.instanceMatrix.count * 2);
    this.mesh.instanceMatrix = new InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.progressAndOpacity = this.createProgressAttribute(capacity);
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }

  private createProgressAttribute(capacity: number): InstancedBufferAttribute {
    const attribute = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    attribute.setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('progressAndOpacity', attribute);
    return attribute;
  }
}
