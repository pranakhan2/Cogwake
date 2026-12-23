// The airship: a long envelope of cream cloth stretched over brass ribs,
// teal at nose and tail, with four fins, and slung beneath it on struts a
// timber gondola with a cabin and gaslit windows. A slow propeller turns on
// an outrigger at each side while it flies, and a little steam trails behind.
// With aether to burn it carries a lit crystal at the nose and one on its crown.
// Origin: at the gondola's keel, mid-ship. Front: +z.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed, type Vec3 } from '../assembly/placement';
import type { Animator } from '../animation/Animator';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createAetherHalo, createAetherLight, type AetherLight } from '../parts/aetherLight';
import { createColumnGeometry, createDiscGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addCrate } from '../parts/cargo';
import { createCrystalGeometry } from '../parts/crystal';
import { createFlag } from '../parts/flag';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { addPorthole } from '../parts/porthole';
import { createEnvelopeGeometry, envelopeRadiusAt, type EnvelopeShape } from './airshipEnvelope';
import { createHullSliceGeometry } from './shipHull';

const envelope: EnvelopeShape = { halfLength: 0.98, radius: 0.31 };
const envelopeHeight = 0.62;
const gondolaOutline = { length: 0.8, beam: 0.2 };
const gondolaDepth = 0.1;
const cabinHeight = 0.12;
const propellerRadius = 0.13;
const propellerAt: Vec3 = [0.27, 0.16, -0.24];
/** Slow enough to count the blades. */
const propellerRadiansPerSecond = 4.5;
/** They turn over lazily in the breeze at the dock. */
const propellerIdleFraction = 0.12;
const ringRibsAt = [-0.72, -0.44, -0.15, 0.15, 0.44, 0.72] as const;
const lengthwiseRibCount = 8;

const aetherLampHeight = 0.14;
const aetherLampRadius = 0.045;
const aetherHaloRadius = 0.42;
/** Where they show from above, which is how an airship is mostly seen. */
const aetherLamps: readonly Vec3[] = [
  [0, envelopeHeight - aetherLampHeight / 2, envelope.halfLength + 0.05],
  [0, envelopeHeight + envelope.radius, 0],
];

export interface AirshipModel extends GameModel {
  /** Shows or hides the lamps of an airship with aether to burn. */
  burnAether(isBurning: boolean): void;
}

export function createAirshipModel(): AirshipModel {
  const ship = new ModelAssembly({ seed: 501 });
  addEnvelope(ship);
  addFins(ship);
  addGondola(ship);
  addSlings(ship);
  const object = new Group();
  object.name = 'airship';
  object.add(ship.buildGroup('airship body'));
  const animators: Animator[] = [];
  for (const side of [-1, 1]) {
    const propeller = createPropeller();
    propeller.position.set(side * propellerAt[0], propellerAt[1], propellerAt[2] - 0.075);
    object.add(propeller);
    animators.push(new SpinningPart(propeller, 'z', side * propellerRadiansPerSecond, propellerIdleFraction));
  }
  const steam = new SmokePlume({
    vents: [[0, 0.17, -0.42]],
    puffRadius: 0.035,
    riseHeight: 0.16,
    lifetimeSeconds: 1.8,
    colour: palette.steamWhite,
    fadeColour: palette.smokeLight,
    puffsPerVent: 5,
    trailBehindDistance: 0.6,
  });
  object.add(steam.mesh, createFlag({ mastTop: [0, envelopeHeight + 0.36, -0.86], width: 0.12, height: 0.07 }));
  const light = createAetherLight();
  const lamps = createAetherLamps(light);
  lamps.visible = false;
  object.add(lamps);
  const model = createGameModel({ object, animators: [...animators, steam, light.glow], ownedMaterials: [light.litMaterial, light.haloMaterial], spinUpRate: 0.6 });
  return { ...model, burnAether: (isBurning) => (lamps.visible = isBurning) };
}

function createAetherLamps(light: AetherLight): Group {
  const crystals = new ModelAssembly({ seed: 503 });
  aetherLamps.forEach((at) => crystals.add(placed(createCrystalGeometry(aetherLampHeight, aetherLampRadius), { at }), palette.aether));
  const lamps = new Group();
  lamps.name = 'aether lamps';
  lamps.add(crystals.buildSingleMesh('aether crystals', light.litMaterial));
  aetherLamps.forEach(([x, y, z]) => lamps.add(createAetherHalo(light, [x, y + aetherLampHeight / 2, z], aetherHaloRadius)));
  return lamps;
}

function addEnvelope(ship: ModelAssembly): void {
  const at: Vec3 = [0, envelopeHeight, 0];
  ship.add(placed(createEnvelopeGeometry(envelope, -0.72, 0.72), { at }), palette.cream);
  ship.add(placed(createEnvelopeGeometry(envelope, 0.72, envelope.halfLength), { at }), palette.patinaTeal);
  ship.add(placed(createEnvelopeGeometry(envelope, -envelope.halfLength, -0.72), { at }), palette.patinaTeal);
  for (const z of ringRibsAt) {
    ship.add(placed(createRingGeometry(envelopeRadiusAt(envelope, z) + 0.002, 0.011, 20), { at: [0, envelopeHeight, z] }), palette.brass, 'metal');
  }
  // Lengthwise ribs, bent from nose to tail in short straight pieces.
  const pieces = 14;
  for (let rib = 0; rib < lengthwiseRibCount; rib += 1) {
    const angle = ((rib + 0.5) / lengthwiseRibCount) * Math.PI * 2;
    const pointAt = (piece: number): Vec3 => {
      const z = -envelope.halfLength * Math.cos((piece / pieces) * Math.PI);
      const radius = envelopeRadiusAt(envelope, z) + 0.002;
      return [Math.cos(angle) * radius, envelopeHeight + Math.sin(angle) * radius, z];
    };
    for (let piece = 0; piece < pieces; piece += 1) {
      ship.add(createRodGeometry(pointAt(piece), pointAt(piece + 1), 0.006, 4), palette.brassLight, 'metal');
    }
  }
  // A brass cap on the nose, with the ring the dock's line is made fast to.
  ship.add(placed(createColumnGeometry(0.07, 0.05, 0.02, 10), { at: [0, envelopeHeight, envelope.halfLength - 0.03], turn: [Math.PI / 2, 0, 0] }), palette.brass, 'metal');
}

/** Two upright and two level fins at the tail, edged in brass. */
function addFins(ship: ModelAssembly): void {
  const reach = 0.32;
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const across: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
    const middle = 0.12 + reach / 2;
    const at: Vec3 = [across[0] * middle, envelopeHeight + across[1] * middle, -0.78];
    const fin = createBevelledBoxGeometry({ width: reach, height: 0.014, depth: 0.26 }, 0.005);
    ship.add(placed(fin, { at, turn: [0, 0, angle] }), palette.roofRed);
    const edge = 0.12 + reach;
    const edgeAt = (z: number): Vec3 => [across[0] * edge, envelopeHeight + across[1] * edge, z];
    ship.add(createRodGeometry(edgeAt(-0.92), edgeAt(-0.65), 0.009, 4), palette.brass, 'metal');
  }
}

function addGondola(ship: ModelAssembly): void {
  ship.add(createHullSliceGeometry(gondolaOutline, 0, gondolaDepth, 0), palette.timber);
  ship.add(createHullSliceGeometry({ length: gondolaOutline.length + 0.03, beam: gondolaOutline.beam + 0.03 }, gondolaDepth - 0.012, gondolaDepth + 0.008, 0), palette.brass, 'metal');
  const cabin = { width: 0.15, height: cabinHeight, depth: 0.36 };
  ship.add(placed(createBevelledBoxGeometry(cabin, 0.012), { at: [0, gondolaDepth, 0.08] }), palette.clothBlue);
  ship.add(placed(createBevelledBoxGeometry({ width: cabin.width + 0.03, height: 0.016, depth: cabin.depth + 0.03 }, 0.005), { at: [0, gondolaDepth + cabinHeight, 0.08] }), palette.copper, 'metal');
  addGaslitWindow(ship, { at: [0, gondolaDepth + 0.07, 0.26], facing: 'front', width: 0.09, height: 0.05, frameColour: palette.brass });
  for (const z of [-0.03, 0.08, 0.19]) {
    addPorthole(ship, { at: [-cabin.width / 2, gondolaDepth + 0.065, z], facing: 'left', radius: 0.024 });
    addPorthole(ship, { at: [cabin.width / 2, gondolaDepth + 0.065, z], facing: 'right', radius: 0.024 });
  }
  addCrate(ship, [0.02, gondolaDepth, -0.18], 0.08, 0.3);
  ship.add(placed(createColumnGeometry(0.035, 0.09, 0.03, 8), { at: [0, gondolaDepth, -0.3] }), palette.copper, 'metal');
}

/** Struts from gondola to envelope, and an outrigger with an engine pod at each side. */
function addSlings(ship: ModelAssembly): void {
  const envelopeUnderside = envelopeHeight - envelope.radius * 0.8;
  for (const side of [-1, 1]) {
    for (const z of [-0.26, 0, 0.3]) {
      ship.add(createRodGeometry([side * 0.08, gondolaDepth, z], [side * 0.17, envelopeUnderside, z * 1.3], 0.007, 4), palette.ironDark);
    }
    const [x, y, z] = propellerAt;
    ship.add(createRodGeometry([side * 0.07, gondolaDepth - 0.02, z], [side * x, y, z], 0.01, 5), palette.brass, 'metal');
    ship.add(createRodGeometry([side * 0.19, envelopeUnderside, z], [side * x, y, z], 0.007, 4), palette.ironDark);
    ship.add(placed(createColumnGeometry(0.034, 0.13, 0.026, 8), { at: [side * x, y, z + 0.06], turn: [-Math.PI / 2, 0, 0] }), palette.copper, 'metal');
  }
}

function createPropeller(): Group {
  const parts = new ModelAssembly({ seed: 502 });
  parts.add(createDiscGeometry(0.022, 0.03, 8), palette.brassLight, 'metal');
  for (let blade = 0; blade < 3; blade += 1) {
    const angle = (blade / 3) * Math.PI * 2;
    const board = createBevelledBoxGeometry({ width: 0.04, height: propellerRadius, depth: 0.01 }, 0.003);
    board.rotateY(0.4);
    parts.add(placed(board, { at: [0, 0, 0], turn: [0, 0, angle] }), palette.timberLight);
  }
  return parts.buildGroup('propeller');
}
