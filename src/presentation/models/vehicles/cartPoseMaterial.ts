// The material hand carts are drawn with: the palette's matte finish plus a
// vertex-shader step that animates every cart and its pusher from four
// numbers per cart, so all carts stay one instanced mesh (one draw call)
// however many there are and wherever each is in its stride.
//
// Each vertex says which part it belongs to (`cartPart`); each cart says
// where it is in its walk (`cartPose`). Legs swing about the hip, the body
// leans about the hip, arms follow the lean from the shoulder while the
// hands stay on the handles, wheels turn about the axle, and the barrow
// bobs a little with each step.

import { MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { walkingLegSwing } from '../animation/walkCycle';

/** Per vertex: [part role, amount, pivot height, pivot forward], in the scaled model's space. */
export const cartPartAttributeName = 'cartPart';
/** Per cart: [stride phase, leg swing, extra lean, wheel angle], all radians. */
export const cartPoseAttributeName = 'cartPose';

/** What each vertex of the cart model is, and so how it moves. */
export const cartPartRoles = {
  /** The barrow and its load: bob with the steps. */
  barrow: 0,
  /** Turns about the axle and bobs with the barrow. */
  wheel: 1,
  /** Body and head: lean about the hips and dip with them. */
  body: 2,
  /** Follows the body by `amount` (1 at the shoulder, 0 at the hand on the handle). */
  arm: 3,
  /** Swings about the hip; `amount` is +1 or -1 for the two legs. */
  leg: 4,
} as const;

export interface CartPoseShape {
  /** The pusher's leg length, which sets how far the hips dip as the legs spread. */
  readonly legLength: number;
  /** How far the barrow rises at the top of each step at a brisk walk. */
  readonly bobHeight: number;
}

function poseVertexCode(shape: CartPoseShape): string {
  return /* glsl */ `
  {
    float role = ${cartPartAttributeName}.x;
    float amount = ${cartPartAttributeName}.y;
    vec2 pivot = ${cartPartAttributeName}.zw;
    float stridePhase = ${cartPoseAttributeName}.x;
    float legSwing = ${cartPoseAttributeName}.y;
    float effort = legSwing / ${walkingLegSwing.toFixed(4)};
    float angle = 0.0;
    float lift = 0.0;
    if (role < 1.5) {
      angle = role > 0.5 ? ${cartPoseAttributeName}.w : 0.0;
      // Up as each foot pushes off: twice per stride.
      lift = ${shape.bobHeight.toFixed(5)} * effort * (0.5 + 0.5 * sin(2.0 * stridePhase));
    } else {
      float legAngle = legSwing * sin(stridePhase);
      float weight = role > 2.5 && role < 3.5 ? amount : 1.0;
      angle = role > 3.5 ? amount * legAngle : ${cartPoseAttributeName}.z * weight;
      lift = -${shape.legLength.toFixed(5)} * (1.0 - cos(legAngle)) * weight;
    }
    // A turn about the x axis through the pivot; a positive angle tips the top forward (+z).
    vec2 fromPivot = vec2(transformed.y, transformed.z) - pivot;
    float turnSine = sin(angle);
    float turnCosine = cos(angle);
    transformed.y = pivot.x + fromPivot.x * turnCosine - fromPivot.y * turnSine + lift;
    transformed.z = pivot.y + fromPivot.x * turnSine + fromPivot.y * turnCosine;
  }
`;
}

function patchVertexShader(shader: WebGLProgramParametersWithUniforms, shape: CartPoseShape): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec4 ${cartPartAttributeName};\nattribute vec4 ${cartPoseAttributeName};`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${poseVertexCode(shape)}`);
}

/** Matte, vertex-coloured and flat-shaded like every other model, posed per cart. */
export function createCartPoseMaterial(shape: CartPoseShape): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, flatShading: true });
  material.onBeforeCompile = (shader) => patchVertexShader(shader, shape);
  material.customProgramCacheKey = () => 'hand cart pose';
  return material;
}

/** The carts' shadows take the same pose. */
export function createCartPoseShadowMaterial(shape: CartPoseShape): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = (shader) => patchVertexShader(shader, shape);
  material.customProgramCacheKey = () => 'hand cart pose shadow';
  return material;
}
