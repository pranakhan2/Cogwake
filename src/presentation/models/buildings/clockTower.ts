// The clock tower: a tall square tower of brick with stone bands, a dial on
// each of its four sides with hands that tick, a long glazed slit in front
// where the pendulum swings, a bell in an open belfry, and a spire of brass.
// It is the tallest thing in town, so it can be told from far off.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { SwingingPart } from '../animation/SwingingPart';
import { TickingHand } from '../animation/TickingHand';
import type { Animator } from '../animation/Animator';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBallGeometry, createColumnGeometry, createDiscGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addDoor } from '../parts/door';
import { pointOnWall, turnTowards, type WallFacing } from '../parts/facing';
import { addFoundation } from '../parts/foundation';
import { addGasLamp } from '../parts/gasLamp';

const plinthHeight = 0.07;
const shaftWidth = 0.34;
const shaftHeight = 0.82;
const clockRoomWidth = 0.42;
const clockRoomHeight = 0.36;
const clockRoomFoot = plinthHeight + shaftHeight;
const dialHeight = clockRoomFoot + clockRoomHeight / 2;
const dialRadius = 0.15;
const belfryFoot = clockRoomFoot + clockRoomHeight + 0.03;
const belfryHeight = 0.2;
const spireFoot = belfryFoot + belfryHeight;
const spireHeight = 0.36;
const facings: readonly WallFacing[] = ['front', 'right', 'back', 'left'];
const hourMarks = 12;

/** The long hand goes round in a minute, so it is seen to move; the short one in twelve. */
const longHandTicksPerTurn = 60;
const shortHandTicksPerTurn = longHandTicksPerTurn * hourMarks;
/** Ten past ten at rest, as clockmakers show their wares. */
const longHandRestRadians = -Math.PI / 3;
const shortHandRestRadians = Math.PI / 3 - Math.PI / 36;

const pendulumPivotY = clockRoomFoot - 0.06;
const pendulumLength = 0.42;
const pendulumSwingRadians = 0.17;
const secondsPerSwing = 2;

export function createClockTowerModel(): GameModel {
  const tower = new ModelAssembly({ groundShadeHeight: 0.16, seed: 401 });
  addShaft(tower);
  addClockRoom(tower);
  addBelfry(tower);
  addSpire(tower);
  addGasLamp(tower, [-0.34, 0, 0.32], 0.3);
  addGasLamp(tower, [0.34, 0, 0.32], 0.3);

  const object = new Group();
  object.name = 'clock tower';
  object.add(tower.buildGroup('clock tower body'));
  const animators: Animator[] = [];
  for (const facing of facings) {
    const longHand = createHand(facing, dialRadius * 0.8, 0.012, 0.022, longHandRestRadians);
    const shortHand = createHand(facing, dialRadius * 0.52, 0.018, 0.016, shortHandRestRadians);
    object.add(longHand.mount, shortHand.mount);
    animators.push(new TickingHand(longHand.hand, longHandTicksPerTurn), new TickingHand(shortHand.hand, shortHandTicksPerTurn));
  }
  const pendulum = createPendulum();
  object.add(pendulum);
  animators.push(new SwingingPart(pendulum, 'z', pendulumSwingRadians, secondsPerSwing));
  return createGameModel({ object, animators });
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
function addClockRoom(tower: ModelAssembly): void {
  tower.add(placed(createBevelledBoxGeometry({ width: clockRoomWidth + 0.05, height: 0.03, depth: clockRoomWidth + 0.05 }, 0.006), { at: [0, clockRoomFoot - 0.015, 0] }), palette.cream);
  tower.add(placed(createBevelledBoxGeometry({ width: clockRoomWidth, height: clockRoomHeight, depth: clockRoomWidth }, 0.012), { at: [0, clockRoomFoot, 0] }), palette.brick);
  tower.add(placed(createBevelledBoxGeometry({ width: clockRoomWidth + 0.07, height: 0.035, depth: clockRoomWidth + 0.07 }, 0.007), { at: [0, clockRoomFoot + clockRoomHeight, 0] }), palette.cream);
  for (const facing of facings) {
    addDial(tower, facing);
  }
}

function addDial(tower: ModelAssembly, facing: WallFacing): void {
  const turn = turnTowards(facing);
  const at = (sideways: number, up: number, outwards: number) => pointOnWall(wallCentre(facing), facing, sideways, up, outwards);
  tower.add(placed(createDiscGeometry(dialRadius, 0.012, 24), { at: at(0, 0, 0.004), turn }), palette.gaslight, 'gaslight');
  tower.add(placed(createRingGeometry(dialRadius, 0.016, 24), { at: at(0, 0, 0.01), turn }), palette.brass, 'metal');
  for (let mark = 0; mark < hourMarks; mark += 1) {
    const angle = (mark / hourMarks) * Math.PI * 2;
    const isQuarter = mark % 3 === 0;
    const outer = dialRadius * 0.88;
    const inner = dialRadius * (isQuarter ? 0.68 : 0.78);
    const markAt = (radius: number) => at(Math.sin(angle) * radius, Math.cos(angle) * radius, 0.013);
    tower.add(createRodGeometry(markAt(inner), markAt(outer), isQuarter ? 0.007 : 0.004, 4), palette.ironDark);
  }
}

/** Where the dial's centre lies on the wall of the clock room. */
function wallCentre(facing: WallFacing): [number, number, number] {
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

/** A hand on a mount that faces its wall; the hand itself turns about the dial's centre. */
function createHand(facing: WallFacing, length: number, width: number, outwards: number, restRadians: number): { mount: Group; hand: Group } {
  const shape = new ModelAssembly({ seed: 402 });
  shape.add(placed(createBevelledBoxGeometry({ width, height: length + 0.03, depth: 0.006 }, 0.002), { at: [0, -0.03, 0] }), palette.ironDark);
  shape.add(placed(createDiscGeometry(0.016, 0.01, 10), { at: [0, 0, 0] }), palette.brass, 'metal');
  const hand = shape.buildGroup('clock hand');
  hand.rotation.z = restRadians;
  const mount = new Group();
  mount.name = 'clock hand mount';
  mount.position.set(...pointOnWall(wallCentre(facing), facing, 0, 0, outwards));
  mount.rotation.set(...turnTowards(facing));
  mount.add(hand);
  return { mount, hand };
}

function createPendulum(): Group {
  const parts = new ModelAssembly({ seed: 403 });
  parts.add(createRodGeometry([0, 0, 0], [0, -pendulumLength + 0.05, 0], 0.006, 5), palette.brassLight, 'metal');
  parts.add(placed(createDiscGeometry(0.042, 0.014, 14), { at: [0, -pendulumLength + 0.045, 0] }), palette.brassLight, 'metal');
  const pendulum = parts.buildGroup('pendulum');
  pendulum.position.set(0, pendulumPivotY, shaftWidth / 2 + 0.03);
  return pendulum;
}
