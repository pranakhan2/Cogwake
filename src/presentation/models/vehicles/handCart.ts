// The hand cart: a two-wheeled timber barrow with iron-shod wheels, pushed
// along the roads by a worker in a work coat, leaning into the handles.
// Carts are many and small, so they are drawn instanced: one mesh for every
// cart with its pusher, and one for every load, each load tinted by what it
// carries (timber brown, stone grey, wheat gold, ore rust, iron blue-black).
// Origin: on the ground at the middle of the cart. Front: +z; the pusher
// walks behind, towards -z.

import { Color, InstancedMesh, Matrix4, type BufferGeometry } from 'three';
import type { ResourceKind } from '../../../game-data';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { matteMaterial, palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createBallGeometry, createColumnGeometry, createDiscGeometry, createRodGeometry } from '../parts/basicSolids';
import { createLumpyBallGeometry } from '../parts/lumpyBall';

const wheelRadius = 0.03;
const bedHeight = 0.05;
const bedLength = 0.12;
const bedWidth = 0.1;
/** Where the pusher stands behind the cart's middle. */
const pusherBehind = -0.13;

/** The colour of each resource's load, as the player knows it from the storehouse. */
export const cartLoadColours: Readonly<Record<ResourceKind, Color>> = {
  wood: palette.timberLight,
  stone: palette.stoneLight,
  food: palette.wheat,
  ironOre: palette.oreRust,
  iron: palette.iron,
};

export interface HandCartFleetModel {
  /** Carts with their pushers. */
  readonly carts: InstancedMesh;
  /** The heap on each cart; hide one by giving it a zero scale. */
  readonly loads: InstancedMesh;
  dispose(): void;
}

/**
 * Carts are drawn a little larger than life, like the workers' tools: at
 * the usual viewing distance a true-to-scale barrow is lost on the road.
 */
const readableScale = 1.4;

export function createHandCartFleetModel(capacity: number): HandCartFleetModel {
  const cartGeometry = createCartGeometry().scale(readableScale, readableScale, readableScale);
  const loadGeometry = createLoadGeometry().scale(readableScale, readableScale, readableScale);
  const carts = new InstancedMesh(cartGeometry, matteMaterial, capacity);
  const loads = new InstancedMesh(loadGeometry, matteMaterial, capacity);
  carts.name = 'hand carts';
  loads.name = 'hand cart loads';
  for (const mesh of [carts, loads]) {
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
    dispose: () => {
      cartGeometry.dispose();
      loadGeometry.dispose();
      carts.dispose();
      loads.dispose();
    },
  };
}

function createCartGeometry(): BufferGeometry {
  const cart = new ModelAssembly({ seed: 83 });
  // The bed: a shallow timber tray on a pair of wheels.
  cart.add(placed(createBevelledBoxGeometry({ width: bedWidth, height: 0.012, depth: bedLength }, 0.003), { at: [0, bedHeight, 0] }), palette.timberDark);
  for (const side of [-1, 1]) {
    cart.add(placed(createBevelledBoxGeometry({ width: 0.008, height: 0.026, depth: bedLength }, 0.002), { at: [side * (bedWidth / 2 - 0.004), bedHeight + 0.01, 0] }), palette.timber);
    cart.add(placed(createDiscGeometry(wheelRadius, 0.012, 10), { at: [side * (bedWidth / 2 + 0.008), wheelRadius, 0.01], turn: [0, 0, Math.PI / 2] }), palette.ironDark);
    // The handles run back from the bed to the pusher's hands.
    cart.add(createRodGeometry([side * 0.035, bedHeight + 0.006, -bedLength / 2], [side * 0.03, 0.075, pusherBehind + 0.035], 0.004, 4), palette.timberDark);
  }
  cart.add(placed(createBevelledBoxGeometry({ width: bedWidth, height: 0.026, depth: 0.008 }, 0.002), { at: [0, bedHeight + 0.01, bedLength / 2 - 0.004] }), palette.timber);
  // A leg at the front to rest on, and the axle.
  cart.add(createRodGeometry([0, bedHeight, bedLength / 2 - 0.01], [0, 0, bedLength / 2 + 0.005], 0.004, 4), palette.timberDark);
  addPusher(cart);
  return cart.buildSingleMesh('hand cart').geometry;
}

/** A worker leaning into the handles, mid-stride. */
function addPusher(cart: ModelAssembly): void {
  const lean = 0.25;
  const hipHeight = 0.062;
  const at = (up: number, forward: number): [number, number, number] => [0, up, pusherBehind + forward + Math.sin(lean) * (up - hipHeight)];
  for (const [side, stride] of [[-1, 0.02], [1, -0.02]] as const) {
    cart.add(createRodGeometry([side * 0.012, hipHeight, pusherBehind], [side * 0.012, 0.004, pusherBehind + stride], 0.008, 5), palette.clothBlue);
    cart.add(placed(createBevelledBoxGeometry({ width: 0.016, height: 0.01, depth: 0.026 }, 0.003), { at: [side * 0.012, 0, pusherBehind + stride + 0.006] }), palette.timberDark);
    cart.add(createRodGeometry([side * 0.025, 0.1, at(0.1, 0)[2]], [side * 0.03, 0.075, pusherBehind + 0.035], 0.006, 5), palette.clothGreen);
  }
  cart.add(placed(createColumnGeometry(0.022, 0.05, 0.018, 7), { at: at(hipHeight, 0), turn: [lean, 0, 0] }), palette.clothGreen);
  cart.add(placed(createBallGeometry(0.019, 1), { at: at(0.124, 0) }), palette.skin);
  cart.add(placed(createColumnGeometry(0.021, 0.012, 0.016, 8), { at: at(0.137, 0) }), palette.timberDark);
}

function createLoadGeometry(): BufferGeometry {
  const heap = new ModelAssembly({ seed: 89 });
  const lump = createLumpyBallGeometry({ radius: 1, lumpiness: 0.18, seed: 91, detail: 1 });
  lump.scale(0.045, 0.03, 0.055);
  heap.add(placed(lump, { at: [0, bedHeight + 0.022, 0] }), new Color('#ffffff'));
  return heap.buildSingleMesh('hand cart load').geometry;
}
