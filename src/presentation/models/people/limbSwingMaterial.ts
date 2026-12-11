// The material a worker is drawn with: the palette's matte finish, plus a
// small vertex-shader step that swings the legs and arms about the hip and
// shoulder. A whole figure stays one mesh and one draw call, yet it walks
// with real strides. Every worker gets its own pair of materials (one for
// colour, one for its shadow) so each can be at its own point in its stride;
// they all share one compiled shader program.

import { MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';

/** Name of the vertex attribute that says which limb a vertex belongs to. */
export const limbAttributeName = 'limb';

/**
 * What the `limb` attribute holds for each vertex: how much it swings with the
 * stride (+1 swings forward on the first half of the stride, -1 backward, 0
 * not at all) and the height of the joint it swings about.
 */
export interface LimbSwing {
  readonly swingDirection: number;
  readonly jointHeight: number;
}

/** The stride shared by a worker's colour and shadow materials. */
export interface StrideUniforms {
  /** Radians through the walk cycle; one full turn is two steps. */
  readonly stridePhase: { value: number };
  /** How far the legs swing either side of upright at the height of the stride, in radians. */
  readonly legSwingRadians: { value: number };
}

/** Arms swing a little less than legs, as they do when walking briskly. */
const armSwingShare = 0.75;

const limbSwingVertexCode = /* glsl */ `
  if (limb.x != 0.0) {
    // Arms carry a smaller swing direction than legs; see the worker model.
    float swing = limb.x * legSwingRadians * sin(stridePhase);
    float swingSine = sin(swing);
    float swingCosine = cos(swing);
    float belowJoint = transformed.y - limb.y;
    float forward = transformed.z;
    transformed.y = limb.y + belowJoint * swingCosine - forward * swingSine;
    transformed.z = belowJoint * swingSine + forward * swingCosine;
  }
`;

function patchVertexShader(shader: WebGLProgramParametersWithUniforms, stride: StrideUniforms): void {
  shader.uniforms['stridePhase'] = stride.stridePhase;
  shader.uniforms['legSwingRadians'] = stride.legSwingRadians;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec2 ${limbAttributeName};\nuniform float stridePhase;\nuniform float legSwingRadians;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${limbSwingVertexCode}`);
}

export function createStrideUniforms(): StrideUniforms {
  return { stridePhase: { value: 0 }, legSwingRadians: { value: 0 } };
}

/** Matte, vertex-coloured and flat-shaded like every other model, with swinging limbs. */
export function createLimbSwingMaterial(stride: StrideUniforms): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, flatShading: true });
  material.onBeforeCompile = (shader) => patchVertexShader(shader, stride);
  // Every worker's material compiles to the same program.
  material.customProgramCacheKey = () => 'worker limb swing';
  return material;
}

/** The figure's shadow swings its limbs too. */
export function createLimbSwingShadowMaterial(stride: StrideUniforms): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = (shader) => patchVertexShader(shader, stride);
  material.customProgramCacheKey = () => 'worker limb swing shadow';
  return material;
}

/** The swing direction an arm takes: opposite to the leg on its own side, and smaller. */
export function armSwingDirection(legSwingDirection: number): number {
  return -legSwingDirection * armSwingShare;
}
