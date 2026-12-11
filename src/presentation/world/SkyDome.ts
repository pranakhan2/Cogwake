// The sky: a large sphere that follows the camera, shaded from a warm hazy
// horizon up to a soft blue zenith, with a gentle glow around the sun. It is
// only seen when the camera tilts low, but it keeps the horizon seamless.

import { BackSide, Mesh, ShaderMaterial, SphereGeometry, type Camera } from 'three';
import { atmosphere } from './atmosphere';

const skyRadius = 1400;

const skyVertexShader = /* glsl */ `
varying vec3 skyDirection;
void main() {
  skyDirection = normalize(position);
  vec4 clipPosition = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Pin the sky to the far plane so it never hides anything.
  gl_Position = clipPosition.xyww;
}
`;

const skyFragmentShader = /* glsl */ `
uniform vec3 zenithColour;
uniform vec3 horizonColour;
uniform vec3 sunColour;
uniform vec3 towardsSun;
varying vec3 skyDirection;
void main() {
  vec3 direction = normalize(skyDirection);
  float upness = clamp(direction.y, 0.0, 1.0);
  vec3 colour = mix(horizonColour, zenithColour, pow(upness, 0.55));
  float sunCloseness = max(dot(direction, towardsSun), 0.0);
  colour += sunColour * (pow(sunCloseness, 8.0) * 0.25 + pow(sunCloseness, 600.0) * 2.0);
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class SkyDome {
  readonly mesh: Mesh;
  private readonly geometry = new SphereGeometry(skyRadius, 32, 16);
  private readonly material = new ShaderMaterial({
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
    uniforms: {
      zenithColour: { value: atmosphere.skyZenithColour },
      horizonColour: { value: atmosphere.hazeColour },
      sunColour: { value: atmosphere.sunColour },
      towardsSun: { value: atmosphere.towardsSun },
    },
    side: BackSide,
    depthWrite: false,
  });

  constructor() {
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.name = 'sky';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  followCamera(camera: Camera): void {
    this.mesh.position.copy(camera.position);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
