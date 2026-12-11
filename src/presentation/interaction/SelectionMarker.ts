// A soft brass ring on the ground under whatever is selected, so the player
// can see what the inspection panel is talking about. It pops into place
// when something new is chosen, breathes gently while it stays, and follows
// moving things (trains, ships, workers) as they go. An outer ring of short
// dashes turns slowly, like a gear, and a faint glow fills the middle.
// The same marker, fainter and without the glow, shows what the mouse
// pointer is over before it is clicked.

import { AdditiveBlending, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, Vector3, type Object3D } from 'three';
import { atmosphere } from '../world/atmosphere';

const markerColour = atmosphere.sunColour.clone().lerp(atmosphere.hazeColour, 0.1).multiplyScalar(1.05);
const breathsPerSecond = 0.8;
/** How long the pop takes when the marker lands on something new. */
const popSeconds = 0.35;
/** Ring radius around a building, a vehicle and a worker, in tiles. */
const radiusByKind = { building: 0.62, train: 0.55, ship: 0.95, worker: 0.16 } as const;
export type MarkedKind = keyof typeof radiusByKind;

export type MarkerStyle = 'selection' | 'hover';

const markerVertexShader = /* glsl */ `
varying vec2 offsetFromCentre;
void main() {
  offsetFromCentre = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const markerFragmentShader = /* glsl */ `
uniform vec3 colour;
uniform float opacity;
uniform float turn;
uniform float glow;
varying vec2 offsetFromCentre;

float band(float distance, float inner, float outer, float softness) {
  return smoothstep(inner - softness, inner, distance) * (1.0 - smoothstep(outer, outer + softness, distance));
}

void main() {
  float distance = length(offsetFromCentre);
  float softness = fwidth(distance) * 1.5;
  float ring = band(distance, 0.74, 0.84, softness);
  float angle = atan(offsetFromCentre.y, offsetFromCentre.x) / 6.2831853 + turn;
  float dashes = step(0.45, fract(angle * 16.0)) * band(distance, 0.89, 0.95, softness);
  float fill = glow * 0.22 * (1.0 - smoothstep(0.2, 0.78, distance));
  float alpha = max(max(ring, dashes * 0.85), fill) * opacity;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(colour, alpha);
}
`;

export class SelectionMarker {
  private readonly geometry = new PlaneGeometry(2, 2);
  private readonly material: ShaderMaterial;
  private readonly ring: Mesh;
  private elapsedSeconds = 0;
  private secondsSinceArrival = popSeconds;
  private currentTarget: Object3D | null = null;

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number, private readonly style: MarkerStyle = 'selection') {
    this.geometry.rotateX(-Math.PI / 2);
    this.material = new ShaderMaterial({
      vertexShader: markerVertexShader,
      fragmentShader: markerFragmentShader,
      uniforms: {
        colour: { value: markerColour },
        opacity: { value: 0 },
        turn: { value: 0 },
        glow: { value: style === 'selection' ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: style === 'selection' ? AdditiveBlending : NormalBlending,
    });
    this.ring = new Mesh(this.geometry, this.material);
    this.ring.visible = false;
    this.ring.renderOrder = 9;
    this.ring.name = `${style} marker`;
    parent.add(this.ring);
  }

  /** Rings `target` (or hides the ring for null), sized for the kind of thing it is. */
  follow(target: Object3D | null, kind: MarkedKind, deltaSeconds: number): void {
    if (target !== this.currentTarget) {
      this.currentTarget = target;
      this.secondsSinceArrival = 0;
    }
    this.ring.visible = target !== null;
    if (target === null) {
      return;
    }
    this.elapsedSeconds += deltaSeconds;
    this.secondsSinceArrival += deltaSeconds;
    const position = target.getWorldPosition(new Vector3());
    const isSelection = this.style === 'selection';
    const breath = isSelection ? 1 + 0.04 * Math.sin(this.elapsedSeconds * breathsPerSecond * Math.PI * 2) : 1;
    this.ring.scale.setScalar(radiusByKind[kind] * breath * this.popScale());
    this.ring.position.set(position.x, Math.max(this.groundHeightAt(position.x, position.z), 0) + 0.03, position.z);
    const fullOpacity = isSelection ? 0.9 : 0.45;
    this.setUniform('opacity', fullOpacity * Math.min(this.secondsSinceArrival / (popSeconds * 0.6), 1));
    this.setUniform('turn', this.elapsedSeconds * (isSelection ? 0.05 : 0.02));
  }

  dispose(): void {
    this.ring.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }

  /** Starts a little wide and eases in with a slight overshoot, so the ring seems to clasp what it marks. */
  private popScale(): number {
    const progress = Math.min(this.secondsSinceArrival / popSeconds, 1);
    const overshoot = 1.7;
    const eased = 1 + (overshoot + 1) * (progress - 1) ** 3 + overshoot * (progress - 1) ** 2;
    return 1.4 - 0.4 * eased;
  }

  private setUniform(name: string, value: number): void {
    const uniform = this.material.uniforms[name];
    if (uniform !== undefined) {
      uniform.value = value;
    }
  }
}
