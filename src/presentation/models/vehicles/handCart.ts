// Hand carts, drawn instanced: one mesh for every cart with its pusher and
// one for every load, each load tinted by what it carries (timber brown,
// stone grey, wheat gold, fish silver, ore rust, clay tan, brick red,
// copper-ore green, iron blue-black). Both read one shared
// per-cart pose, so each pusher strides, leans and turns the wheels at its
// own pace without costing a draw call per cart. The shape is in
// handCartGeometry, the movement in cartPoseMaterial.

import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4 } from 'three';
import type { ResourceKind } from '../../../game-data';
import { matteMaterial, palette } from '../materials';
import { cartPoseAttributeName, createCartPoseMaterial, createCartPoseShadowMaterial } from './cartPoseMaterial';
import { createCartGeometry, createLoadGeometry, handCartShape } from './handCartGeometry';

/** The colour of each resource's load, as the player knows it from the storehouse. */
export const cartLoadColours: Readonly<Record<ResourceKind, Color>> = {
  wood: palette.timberLight,
  stone: palette.stoneLight,
  food: palette.wheat,
  fish: palette.fishSilver,
  ironOre: palette.oreRust,
  coal: palette.coalBlack,
  steel: palette.steelBlue,
  clay: palette.clay,
  bricks: palette.brick,
  copper: palette.copperGreen,
  brass: palette.brass,
  aether: palette.aether,
  iron: palette.iron,
};

/**
 * Carts are drawn a little larger than life, like the workers' tools: at
 * the usual viewing distance a true-to-scale barrow is lost on the road.
 */
export const handCartScale = 1.4;
/** The pusher's leg, as drawn. */
export const cartPusherLegLength = handCartShape.hipHeight * handCartScale;
/** The wheel, as drawn: it turns once for every 2π of these covered. */
export const cartWheelRadius = handCartShape.wheelRadius * handCartScale;
/** How far the barrow rises with each step at a brisk walk. */
const bobHeight = 0.004;

export interface HandCartFleetModel {
  /** Carts with their pushers. */
  readonly carts: InstancedMesh;
  /** The heap on each cart; hide one by giving it a zero scale. */
  readonly loads: InstancedMesh;
  /** Each cart's [stride phase, leg swing, extra lean, wheel angle]; flag `needsUpdate` after writing. */
  readonly poses: InstancedBufferAttribute;
  dispose(): void;
}

export function createHandCartFleetModel(capacity: number): HandCartFleetModel {
  const shape = { legLength: cartPusherLegLength, bobHeight };
  const material = createCartPoseMaterial(shape);
  material.roughness = matteMaterial.roughness;
  const shadowMaterial = createCartPoseShadowMaterial(shape);
  const poses = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const cartGeometry = createCartGeometry(handCartScale);
  const loadGeometry = createLoadGeometry(handCartScale);
  const carts = new InstancedMesh(cartGeometry, material, capacity);
  const loads = new InstancedMesh(loadGeometry, material, capacity);
  carts.name = 'hand carts';
  loads.name = 'hand cart loads';
  for (const mesh of [carts, loads]) {
    // Both meshes read the same poses, so a load rides its own cart's bob.
    mesh.geometry.setAttribute(cartPoseAttributeName, poses);
    mesh.customDepthMaterial = shadowMaterial;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.frustumCulled = false;
  }
  // Set a first colour so three.js gives the loads a per-instance colour buffer.
  loads.setColorAt(0, cartLoadColours.wood);
  loads.setMatrixAt(0, new Matrix4());
  return {
    carts,
    loads,
    poses,
    dispose: () => {
      cartGeometry.dispose();
      loadGeometry.dispose();
      carts.dispose();
      loads.dispose();
      material.dispose();
      shadowMaterial.dispose();
    },
  };
}
