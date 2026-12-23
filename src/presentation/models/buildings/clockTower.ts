// The clock tower: a tall square tower of brick with stone bands, a dial on
// each of its four sides with hands that tick, a long glazed slit in front
// where the pendulum swings, a bell in an open belfry, and a spire of brass.
// It is the tallest thing in town, so it can be told from far off. Fitted
// with an aether lamp, a crystal hangs in the belfry above the bell and
// lights the dials too, and the tower shines softly at all hours.

import { Group, type Mesh } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed, type Vec3 } from '../assembly/placement';
import { SwingingPart } from '../animation/SwingingPart';
import type { Animator } from '../animation/Animator';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createAetherHalo, createAetherLight, type AetherLight } from '../parts/aetherLight';
import { createBallGeometry, createColumnGeometry, createDiscGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createCrystalGeometry } from '../parts/crystal';
import { addDialMarks, createClockHands, createDialFace } from '../parts/clockDial';
import { addDoor } from '../parts/door';
import { pointOnWall, type WallFacing } from '../parts/facing';
import { addFoundation } from '../parts/foundation';
import { addGasLamp } from '../parts/gasLamp';

const plinthHeight = 0.07;
const shaftWidth = 0.34;
const shaftHeight = 0.82;
const clockRoomWidth = 0.42;
const clockRoomHeight = 0.36;
const clockRoomFoot = plinthHeight + shaftHeight;
const dialHeight = clockRoomFoot + clockRoomHeight / 2;
const belfryFoot = clockRoomFoot + clockRoomHeight + 0.03;
const belfryHeight = 0.2;
const spireFoot = belfryFoot + belfryHeight;
const spireHeight = 0.36;
const facings: readonly WallFacing[] = ['front', 'right', 'back', 'left'];

const pendulumPivotY = clockRoomFoot - 0.06;
const pendulumLength = 0.42;
const pendulumSwingRadians = 0.17;
const secondsPerSwing = 2;

/** What lights the dials: gas, brighter as evening falls, or aether, always. */
type ClockLight = 'gas' | 'aether';

const crystalHeight = 0.15;
const crystalFoot = belfryFoot + 0.145;
const haloRadius = 0.85;

export function createClockTowerModel(): GameModel {
  return createTower('gas');
}

export function createAetherClockModel(): GameModel {
  return createTower('aether');
}

function createTower(clockLight: ClockLight): GameModel {
  const tower = new ModelAssembly({ groundShadeHeight: 0.16, seed: 401 });
  addShaft(tower);
  addClockRoom(tower, clockLight);
  addBelfry(tower);
  addSpire(tower);
  addGasLamp(tower, [-0.34, 0, 0.32], 0.3);
  addGasLamp(tower, [0.34, 0, 0.32], 0.3);

  const object = new Group();
  object.name = 'clock tower';
  object.add(tower.buildGroup('clock tower body'));
  const animators: Animator[] = [];
  for (const facing of facings) {
    const hands = createClockHands(dialCentre(facing), facing);
    object.add(...hands.mounts);
    animators.push(...hands.animators);
  }
  const pendulum = createPendulum();
  object.add(pendulum);
  animators.push(new SwingingPart(pendulum, 'z', pendulumSwingRadians, secondsPerSwing));
  if (clockLight === 'gas') {
    return createGameModel({ object, animators });
  }
  const light = createAetherLight();
  object.add(createAetherLamp(light), createAetherHalo(light, [0, crystalFoot, 0], haloRadius));
  return createGameModel({ object, animators: [...animators, light.glow], ownedMaterials: [light.litMaterial, light.haloMaterial] });
}

/** The crystal over the bell, and the four dials it shines through. */
function createAetherLamp(light: AetherLight): Mesh {
  const lit = new ModelAssembly({ seed: 404 });
  lit.add(placed(createCrystalGeometry(crystalHeight, 0.055), { at: [0, crystalFoot, 0] }), palette.aether);
  for (const facing of facings) {
    lit.add(createDialFace(dialCentre(facing), facing), palette.aether);
  }
  const lamp = lit.buildSingleMesh('aether lamp', light.litMaterial);
  lamp.castShadow = false;
  return lamp;
}

/** Brick, stone at the corners, a band half-way, a door behind and the pendulum's slit in front. */
function addShaft(tower: ModelAssembly): void {
  addFoundation(tower, { width: shaftWidth + 0.14, depth: shaftWidth + 0.14, height: plinthHeight });
  tower.add(placed(createBevelledBoxGeometry({ width: shaftWidth, height: shaftHeight, depth: shaftWidth }, 0.01), { at: [0, plinthHeight, 0] }), palette.brick);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const corner = createBevelledBoxGeometry({ width: 0.05, height: shaftHeight, depth: 0.05 }, 0.006);
      tower.add(placed(corner, { at: [x * (shaftWidth / 2 - 0.015), plinthHeight, z * (shaftWidth / 2 - 0.015)] }), palette.stoneLight);
    }
  }
  tower.add(placed(createBevelledBoxGeometry({ width: shaftWidth + 0.04, height: 0.025, depth: shaftWidth + 0.04 }, 0.005), { at: [0, plinthHeight + 0.24, 0] }), palette.cream);
  addDoor(tower, { at: [0, plinthHeight, shaftWidth / 2], facing: 'front', width: 0.1, height: 0.17, colour: palette.clothBlue });
  // The slit: a brass frame round a dark case, with the pendulum hung before it.
  const slitFoot = pendulumPivotY - pendulumLength - 0.03;
  tower.add(placed(createBevelledBoxGeometry({ width: 0.21, height: pendulumLength + 0.08, depth: 0.014 }, 0.005), { at: [0, slitFoot, shaftWidth / 2] }), palette.brass, 'metal');
  tower.add(placed(createBevelledBoxGeometry({ width: 0.17, height: pendulumLength + 0.04, depth: 0.014 }, 0.004), { at: [0, slitFoot + 0.02, shaftWidth / 2 + 0.005] }), palette.ironDark);
}

/** Wider than the shaft, on a stone shelf, with a dial on every side. */
function addClockRoom(tower: ModelAssembly, clockLight: ClockLight): void {
  tower.add(placed(createBevelledBoxGeometry({ width: clockRoomWidth + 0.05, height: 0.03, depth: clockRoomWidth + 0.05 }, 0.006), { at: [0, clockRoomFoot - 0.015, 0] }), palette.cream);
  tower.add(placed(createBevelledBoxGeometry({ width: clockRoomWidth, height: clockRoomHeight, depth: clockRoomWidth }, 0.012), { at: [0, clockRoomFoot, 0] }), palette.brick);
  tower.add(placed(createBevelledBoxGeometry({ width: clockRoomWidth + 0.07, height: 0.035, depth: clockRoomWidth + 0.07 }, 0.007), { at: [0, clockRoomFoot + clockRoomHeight, 0] }), palette.cream);
  for (const facing of facings) {
    // An aether-lit dial's face is part of the lamp (createAetherLamp).
    if (clockLight === 'gas') {
      tower.add(createDialFace(dialCentre(facing), facing), palette.gaslight, 'gaslight');
    }
    addDialMarks(tower, dialCentre(facing), facing);
  }
}

/** Where the dial's centre lies on the wall of the clock room. */
function dialCentre(facing: WallFacing): Vec3 {
  const [x, , z] = pointOnWall([0, 0, 0], facing, 0, 0, clockRoomWidth / 2);
  return [x, dialHeight, z];
}

/** Four posts and a bell between them. */
function addBelfry(tower: ModelAssembly): void {
  const postReach = clockRoomWidth / 2 - 0.05;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      tower.add(placed(createBevelledBoxGeometry({ width: 0.045, height: belfryHeight, depth: 0.045 }, 0.006), { at: [x * postReach, belfryFoot, z * postReach] }), palette.stoneLight);
    }
  }
  const bellFoot = belfryFoot + 0.045;
  tower.add(placed(createColumnGeometry(0.085, 0.09, 0.045, 12), { at: [0, bellFoot, 0] }), palette.brassLight, 'metal');
  tower.add(placed(createColumnGeometry(0.095, 0.018, 0.085, 12), { at: [0, bellFoot - 0.01, 0] }), palette.brass, 'metal');
  tower.add(placed(createBallGeometry(0.02, 1), { at: [0, bellFoot - 0.014, 0] }), palette.ironDark);
  tower.add(createRodGeometry([-postReach, belfryFoot + 0.155, 0], [postReach, belfryFoot + 0.155, 0], 0.012, 5), palette.timberDark);
}

function addSpire(tower: ModelAssembly): void {
  const eaves = clockRoomWidth + 0.03;
  tower.add(placed(createBevelledBoxGeometry({ width: eaves, height: 0.03, depth: eaves }, 0.006), { at: [0, spireFoot, 0] }), palette.cream);
  // Four-sided, so turned by an eighth to stand square with the walls.
  tower.add(placed(createColumnGeometry(eaves * 0.7, spireHeight, 0.02, 4), { at: [0, spireFoot + 0.03, 0], turn: [0, Math.PI / 4, 0] }), palette.brassLight, 'metal');
  const tip = spireFoot + spireHeight + 0.03;
  tower.add(createRodGeometry([0, tip - 0.02, 0], [0, tip + 0.12, 0], 0.007, 5), palette.ironDark);
  tower.add(placed(createBallGeometry(0.028, 1), { at: [0, tip + 0.03, 0] }), palette.copper, 'metal');
}

function createPendulum(): Group {
  const parts = new ModelAssembly({ seed: 403 });
  parts.add(createRodGeometry([0, 0, 0], [0, -pendulumLength + 0.05, 0], 0.006, 5), palette.brassLight, 'metal');
  parts.add(placed(createDiscGeometry(0.042, 0.014, 14), { at: [0, -pendulumLength + 0.045, 0] }), palette.brassLight, 'metal');
  const pendulum = parts.buildGroup('pendulum');
  pendulum.position.set(0, pendulumPivotY, shaftWidth / 2 + 0.03);
  return pendulum;
}
