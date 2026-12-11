// Soft dark patches on the ground under small things (workers), the way a
// figure on a sunny day is anchored by the shade at its feet. The sun's
// shadow map is too coarse for something so small at most zooms, so these
// do the job instead: all of them are instances of one quad, one draw call.

import { Group, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';

const contactShadowVertexShader = /* glsl */ `
varying vec2 offsetFromCentre;
void main() {
  offsetFromCentre = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const contactShadowFragmentShader = /* glsl */ `
uniform float darkness;
varying vec2 offsetFromCentre;
void main() {
  float distanceFromCentre = length(offsetFromCentre);
  float shade = darkness * pow(1.0 - smoothstep(0.0, 1.0, distanceFromCentre), 1.6);
  gl_FragColor = vec4(0.08, 0.07, 0.05, shade);
}
`;

/** Lifts each patch a hair off the ground so it never flickers against it. */
const liftAboveGroundTiles = 0.006;
const flatOnTheGround = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

export class ContactShadows {
  readonly object = new Group();
  private mesh: InstancedMesh;
  private readonly geometry = new PlaneGeometry(2, 2);
  private readonly material = new ShaderMaterial({
    vertexShader: contactShadowVertexShader,
    fragmentShader: contactShadowFragmentShader,
    uniforms: { darkness: { value: 0.42 } },
    transparent: true,
    depthWrite: false,
  });
  private shown = 0;
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly scale = new Vector3();

  constructor(capacity: number) {
    this.object.name = 'contact shadows';
    this.mesh = this.createMesh(capacity);
  }

  get capacity(): number {
    return this.mesh.instanceMatrix.count;
  }

  /** Makes room for at least `count` patches; the patches must be added again afterwards. */
  ensureCapacity(count: number): void {
    if (count <= this.capacity) {
      return;
    }
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh = this.createMesh(count);
  }

  /** Starts a new frame's set of patches. */
  clear(): void {
    this.shown = 0;
  }

  /** Adds a round patch `radius` across, centred under `x, z` on the ground at `groundHeight`. */
  add(x: number, groundHeight: number, z: number, radius: number): void {
    if (this.shown >= this.capacity) {
      return;
    }
    this.position.set(x, groundHeight + liftAboveGroundTiles, z);
    this.matrix.compose(this.position, flatOnTheGround, this.scale.set(radius, radius, radius));
    this.mesh.setMatrixAt(this.shown, this.matrix);
    this.shown += 1;
  }

  /** Shows the patches added since `clear`. */
  finish(): void {
    this.mesh.count = this.shown;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private createMesh(capacity: number): InstancedMesh {
    const mesh = new InstancedMesh(this.geometry, this.material, capacity);
    mesh.frustumCulled = false;
    // After the ground, before the sea and the markers that float over everything.
    mesh.renderOrder = 0.5;
    mesh.count = 0;
    this.object.add(mesh);
    return mesh;
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
