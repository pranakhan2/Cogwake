// The hand cart's shape: a two-wheeled timber barrow with iron-shod, spoked
// wheels, pushed by a worker in a work coat whose hands rest on the handles.
// Each part is tagged with how it moves (see cartPoseMaterial): the legs
// hang straight and the shader swings them, so the figure built here is the
// pusher standing; walking, leaning and turning wheels are all posed per cart.
// Origin: on the ground at the middle of the cart. Front: +z; the pusher
// walks behind, towards -z.

import { BufferAttribute, Color, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createBallGeometry, createColumnGeometry, createDiscGeometry, createRodGeometry } from '../parts/basicSolids';
import { createLumpyBallGeometry } from '../parts/lumpyBall';
import { cartPartAttributeName, cartPartRoles } from './cartPoseMaterial';

export const handCartShape = {
  wheelRadius: 0.03,
  /** The axle sits a little forward of the bed's middle. */
  axleForward: 0.01,
  bedHeight: 0.05,
  bedLength: 0.12,
  bedWidth: 0.1,
  /** Where the pusher stands behind the cart's middle. */
  pusherBehind: -0.13,
  hipHeight: 0.062,
  shoulderHeight: 0.1,
  /** Where the hands hold the handles. */
  handleHeight: 0.075,
  /** How far the pusher leans into the handles when standing. */
  standingLean: 0.25,
} as const;

const { wheelRadius, axleForward, bedHeight, bedLength, bedWidth, pusherBehind, hipHeight, shoulderHeight, handleHeight, standingLean } = handCartShape;
const handleEnd = pusherBehind + 0.035;

/** How a vertex moves: its role, an amount, and the joint it turns about (height, forward). */
type PartTag = (y: number) => readonly [number, number, number, number];

/** The barrow, its wheels and the pusher, as one geometry with every vertex tagged; scaled by `scale`. */
export function createCartGeometry(scale: number): BufferGeometry {
  const hip = (role: number, amount = 0): PartTag => () => [role, amount, hipHeight * scale, pusherBehind * scale];
  const parts = [
    tagged(addBarrow, () => [cartPartRoles.barrow, 0, 0, 0]),
    tagged(addWheels, () => [cartPartRoles.wheel, 0, wheelRadius * scale, axleForward * scale]),
    tagged(addBodyAndHead, hip(cartPartRoles.body)),
    // An arm follows the body fully at the shoulder and not at all at the hand.
    tagged(addArms, (y) => [cartPartRoles.arm, Math.min(Math.max((y - handleHeight) / (shoulderHeight - handleHeight), 0), 1), hipHeight * scale, pusherBehind * scale]),
    tagged((cart) => addLeg(cart, -1), hip(cartPartRoles.leg, -1)),
    tagged((cart) => addLeg(cart, 1), hip(cartPartRoles.leg, 1)),
  ];
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  merged.scale(scale, scale, scale);
  merged.computeBoundingSphere();
  return merged;
}

/** The heap on the cart, white so each cart's load colour tints it. */
export function createLoadGeometry(scale: number): BufferGeometry {
  const heap = new ModelAssembly({ seed: 89 });
  const lump = createLumpyBallGeometry({ radius: 1, lumpiness: 0.18, seed: 91, detail: 1 });
  lump.scale(0.045, 0.03, 0.055);
  heap.add(placed(lump, { at: [0, bedHeight + 0.022, 0] }), new Color('#ffffff'));
  const geometry = heap.buildSingleMesh('hand cart load').geometry;
  tagEveryVertex(geometry, () => [cartPartRoles.barrow, 0, 0, 0]);
  geometry.scale(scale, scale, scale);
  return geometry;
}

function tagged(addParts: (cart: ModelAssembly) => void, tag: PartTag): BufferGeometry {
  const assembly = new ModelAssembly({ seed: 83 });
  addParts(assembly);
  const geometry = assembly.buildSingleMesh('hand cart part').geometry;
  tagEveryVertex(geometry, tag);
  return geometry;
}

function tagEveryVertex(geometry: BufferGeometry, tag: PartTag): void {
  const positions = geometry.getAttribute('position');
  const values = new Float32Array(positions.count * 4);
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    values.set(tag(positions.getY(vertex)), vertex * 4);
  }
  geometry.setAttribute(cartPartAttributeName, new BufferAttribute(values, 4));
}

function addBarrow(cart: ModelAssembly): void {
  // The bed: a shallow timber tray.
  cart.add(placed(createBevelledBoxGeometry({ width: bedWidth, height: 0.012, depth: bedLength }, 0.003), { at: [0, bedHeight, 0] }), palette.timberDark);
  for (const side of [-1, 1]) {
    cart.add(placed(createBevelledBoxGeometry({ width: 0.008, height: 0.026, depth: bedLength }, 0.002), { at: [side * (bedWidth / 2 - 0.004), bedHeight + 0.01, 0] }), palette.timber);
    // The handles run back from the bed to the pusher's hands.
    cart.add(createRodGeometry([side * 0.035, bedHeight + 0.006, -bedLength / 2], [side * 0.03, handleHeight, handleEnd], 0.004, 4), palette.timberDark);
  }
  cart.add(placed(createBevelledBoxGeometry({ width: bedWidth, height: 0.026, depth: 0.008 }, 0.002), { at: [0, bedHeight + 0.01, bedLength / 2 - 0.004] }), palette.timber);
  // A leg at the front to rest on.
  cart.add(createRodGeometry([0, bedHeight, bedLength / 2 - 0.01], [0, 0, bedLength / 2 + 0.005], 0.004, 4), palette.timberDark);
}

/** Iron-shod wheels with a cross of light spokes, so their turning shows. Each stands upright with its axle across the cart (along x). */
function addWheels(cart: ModelAssembly): void {
  const spokeReach = wheelRadius * 0.85;
  for (const side of [-1, 1]) {
    const x = side * (bedWidth / 2 + 0.008);
    const outside = x + side * 0.007;
    cart.add(placed(createDiscGeometry(wheelRadius, 0.012, 10), { at: [x, wheelRadius, axleForward], turn: [0, Math.PI / 2, 0] }), palette.ironDark);
    cart.add(createRodGeometry([outside, wheelRadius - spokeReach, axleForward], [outside, wheelRadius + spokeReach, axleForward], 0.0035, 4), palette.timberLight);
    cart.add(createRodGeometry([outside, wheelRadius, axleForward - spokeReach], [outside, wheelRadius, axleForward + spokeReach], 0.0035, 4), palette.timberLight);
  }
}

/** Height above the hips, to forward of the standing pusher: the body leans into the handles. */
function leaning(up: number): [number, number, number] {
  return [0, up, pusherBehind + Math.sin(standingLean) * (up - hipHeight)];
}

function addBodyAndHead(cart: ModelAssembly): void {
  cart.add(placed(createColumnGeometry(0.022, 0.05, 0.018, 7), { at: leaning(hipHeight), turn: [standingLean, 0, 0] }), palette.clothGreen);
  cart.add(placed(createBallGeometry(0.019, 1), { at: leaning(0.124) }), palette.skin);
  cart.add(placed(createColumnGeometry(0.021, 0.012, 0.016, 8), { at: leaning(0.137) }), palette.timberDark);
}

function addArms(cart: ModelAssembly): void {
  for (const side of [-1, 1]) {
    cart.add(createRodGeometry([side * 0.025, shoulderHeight, leaning(shoulderHeight)[2]], [side * 0.03, handleHeight, handleEnd], 0.006, 5), palette.clothGreen);
    cart.add(placed(createBallGeometry(0.006, 0), { at: [side * 0.03, handleHeight, handleEnd] }), palette.skin);
  }
}

/** A leg hanging straight from the hip, boot and all. */
function addLeg(cart: ModelAssembly, side: number): void {
  cart.add(createRodGeometry([side * 0.012, hipHeight, pusherBehind], [side * 0.012, 0.004, pusherBehind], 0.008, 5), palette.clothBlue);
  cart.add(placed(createBevelledBoxGeometry({ width: 0.016, height: 0.01, depth: 0.026 }, 0.003), { at: [side * 0.012, 0, pusherBehind + 0.006] }), palette.timberDark);
}
