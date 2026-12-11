// Optional finishing passes for the high quality tier: a soft bloom that
// makes gaslit windows and furnace glow bleed warmly into the air, then a
// gentle colour grade (warm highlights, cool shadows, a touch more colour)
// before tone mapping. Lower tiers render straight to the screen instead.

import { HalfFloatType, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** Only light brighter than this blooms: emissive glow and sun glints, not sunlit walls. */
const bloomThreshold = 0.92;
const bloomStrength = 0.38;
const bloomRadius = 0.45;
/** Multisampling inside the off-screen target, since the canvas's own antialiasing is bypassed. */
const multisampleCount = 4;

const colourGradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `
    varying vec2 screenCoordinate;
    void main() {
      screenCoordinate = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 screenCoordinate;
    void main() {
      vec4 scene = texture2D(tDiffuse, screenCoordinate);
      vec3 colour = scene.rgb;
      float brightness = dot(colour, vec3(0.2126, 0.7152, 0.0722));
      colour = mix(vec3(brightness), colour, 1.08);
      vec3 shadowTint = vec3(0.97, 1.0, 1.04);
      vec3 highlightTint = vec3(1.04, 1.01, 0.95);
      colour *= mix(shadowTint, highlightTint, smoothstep(0.05, 0.8, brightness));
      gl_FragColor = vec4(max(colour, 0.0), scene.a);
    }
  `,
};

export class PostProcessing {
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    const size = renderer.getDrawingBufferSize(new Vector2());
    const target = new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples: multisampleCount });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    // Bloom is worked out at half resolution: it is blurry anyway, and this halves its cost.
    this.bloomPass = new UnrealBloomPass(new Vector2(size.x / 2, size.y / 2), bloomStrength, bloomRadius, bloomThreshold);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new ShaderPass(colourGradeShader));
    this.composer.addPass(new OutputPass());
  }

  setSize(widthPixels: number, heightPixels: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(widthPixels, heightPixels);
  }

  render(deltaSeconds: number): void {
    this.composer.render(deltaSeconds);
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.composer.dispose();
  }
}
