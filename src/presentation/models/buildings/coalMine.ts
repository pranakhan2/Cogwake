// The coal mine: a stout timber headframe over the shaft with a great brass
// winding wheel that turns while coal is raised, a brick winding house with
// a tall smoking stack behind it, and a covered screen that slopes down to
// an iron hopper, black heaps of coal at its foot.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createColumnGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addBrickChimney } from '../parts/chimney';
import { addDoor } from '../parts/door';
import { addFoundation } from '../parts/foundation';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createRockMassGeometry } from '../parts/rockMass';
import { addSpokedWheel } from '../parts/spokedWheel';

const shaftCentre: Vec3 = [-0.18, 0, 0.1];
const headframeHeight = 0.72;
const windingWheelRadius = 0.16;
const windingWheelCentre: Vec3 = [shaftCentre[0], headframeHeight + 0.03, shaftCentre[2]];
const windingHouseCentre: Vec3 = [-0.14, 0, -0.29];
const windingHouseWidth = 0.44;
const windingHouseDepth = 0.24;
const windingHouseWallHeight = 0.24;
const plinthHeight = 0.04;
/** The screen carries coal from the shaft's landing down to the hopper. */
const screenTop: Vec3 = [-0.06, 0.4, 0.1];
const screenFoot: Vec3 = [0.24, 0.24, 0.1];

export function createCoalMineModel(): GameModel {
  const mine = new ModelAssembly({ groundShadeHeight: 0.1, seed: 61 });
  addShaftCollar(mine);
  addHeadframe(mine);
  const stackTop = addWindingHouse(mine);
  addWindingCables(mine);
  addScreen(mine);
  addHopper(mine);
  addCoalHeaps(mine);

  const windingWheel = createWindingWheel();
  const smoke = new SmokePlume({
    vents: [stackTop],
    puffRadius: 0.055,
    riseHeight: 0.6,
    lifetimeSeconds: 3.4,
    colour: palette.smokeDark,
    fadeColour: palette.smokeLight,
    puffsPerVent: 9,
  });

  const object = new Group();
  object.name = 'coal mine';
  object.add(mine.buildGroup('coal mine body'), windingWheel, smoke.mesh);
  return createGameModel({ object, animators: [new SpinningPart(windingWheel, 'x', 2.1), smoke] });
}

function addShaftCollar(mine: ModelAssembly): void {
  const [x, , z] = shaftCentre;
  mine.add(placed(createBevelledBoxGeometry({ width: 0.3, height: 0.06, depth: 0.28 }, 0.012), { at: [x, -0.01, z] }), palette.brick);
  mine.add(placed(createBevelledBoxGeometry({ width: 0.17, height: 0.006, depth: 0.15 }, 0.002), { at: [x, 0.05, z] }), palette.coalBlack);
}

/** Four splayed timber legs, cross-braced, with two back stays to the winding house. */
function addHeadframe(mine: ModelAssembly): void {
  const [x, , z] = shaftCentre;
  const foot = 0.13;
  const head = 0.06;
  const spreadAt = (share: number) => foot + (head - foot) * share;
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      mine.add(createRodGeometry([x + sideX * foot, 0, z + sideZ * foot], [x + sideX * head, headframeHeight, z + sideZ * 0.04], 0.018, 4), palette.timber);
    }
    mine.add(createRodGeometry([x + sideX * 0.09, 0, z - 0.32], [x + sideX * head, headframeHeight - 0.02, z - 0.03], 0.016, 4), palette.timberDark);
  }
  for (const [low, high] of [[0.05, 0.4], [0.4, 0.8]] as const) {
    for (const sideZ of [-1, 1]) {
      const near = z + sideZ * spreadAt(low);
      const far = z + sideZ * spreadAt(high);
      mine.add(createRodGeometry([x - spreadAt(low), headframeHeight * low, near], [x + spreadAt(high), headframeHeight * high, far], 0.008, 4), palette.timberLight);
      mine.add(createRodGeometry([x + spreadAt(low), headframeHeight * low, near], [x - spreadAt(high), headframeHeight * high, far], 0.008, 4), palette.timberLight);
    }
  }
  mine.add(placed(createBevelledBoxGeometry({ width: 0.19, height: 0.03, depth: 0.15 }, 0.006), { at: [x, headframeHeight - 0.02, z] }), palette.timberDark);
  for (const sideX of [-1, 1]) {
    mine.add(placed(createBevelledBoxGeometry({ width: 0.02, height: 0.05, depth: 0.05 }, 0.004), { at: [x + sideX * 0.055, headframeHeight, z] }), palette.brass, 'metal');
  }
  mine.add(createRodGeometry([x - 0.065, windingWheelCentre[1], z], [x + 0.065, windingWheelCentre[1], z], 0.01, 6), palette.ironDark);
}

/** Returns the top of its stack. */
function addWindingHouse(mine: ModelAssembly): Vec3 {
  const [x, , z] = windingHouseCentre;
  addFoundation(mine, { width: windingHouseWidth + 0.04, depth: windingHouseDepth + 0.04, height: plinthHeight, centreX: x, centreZ: z });
  mine.add(placed(createBevelledBoxGeometry({ width: windingHouseWidth, height: windingHouseWallHeight, depth: windingHouseDepth }, 0.012), { at: [x, plinthHeight, z] }), palette.brick);
  mine.add(placed(createBevelledBoxGeometry({ width: windingHouseWidth + 0.01, height: 0.016, depth: windingHouseDepth + 0.01 }, 0.003), { at: [x, plinthHeight + 0.14, z] }), palette.cream);
  const eavesHeight = plinthHeight + windingHouseWallHeight;
  addGableRoof(mine, {
    centreX: x,
    centreZ: z,
    eavesHeight,
    length: windingHouseWidth,
    span: windingHouseDepth,
    rise: 0.11,
    overhang: 0.03,
    roofColour: palette.roofSlate,
    gableColour: palette.brick,
  });
  const frontZ = z + windingHouseDepth / 2;
  addDoor(mine, { at: [x - 0.14, plinthHeight, frontZ], facing: 'front', width: 0.08, height: 0.15, colour: palette.timberDark });
  addGaslitWindow(mine, { at: [x + 0.14, plinthHeight + 0.13, frontZ], facing: 'front', width: 0.08, height: 0.1, hasArchedHead: true, frameColour: palette.cream });
  return addBrickChimney(mine, { at: [0.15, 0, z], height: 0.92, width: 0.11, colour: palette.brick });
}

function addWindingCables(mine: ModelAssembly): void {
  const [x, y, z] = windingWheelCentre;
  mine.add(createRodGeometry([x, y + windingWheelRadius - 0.01, z], [x, plinthHeight + 0.3, windingHouseCentre[2]], 0.004, 3), palette.ironDark);
  mine.add(createRodGeometry([x, y, z + windingWheelRadius - 0.01], [x, 0.05, z + 0.03], 0.004, 3), palette.ironDark);
}

/** A boarded chute under a little tin roof, sloping from the headframe to the hopper. */
function addScreen(mine: ModelAssembly): void {
  const [topX, topY, z] = screenTop;
  const [footX, footY] = screenFoot;
  const slope = Math.atan2(footY - topY, footX - topX);
  const middle: Vec3 = [(topX + footX) / 2, (topY + footY) / 2, z];
  const length = Math.hypot(footX - topX, footY - topY) + 0.04;
  mine.add(placed(createBevelledBoxGeometry({ width: length, height: 0.09, depth: 0.12 }, 0.006), { at: middle, turn: [0, 0, slope] }), palette.timber);
  mine.add(placed(createBevelledBoxGeometry({ width: length + 0.03, height: 0.014, depth: 0.16 }, 0.004), { at: [middle[0], middle[1] + 0.09, z], turn: [0, 0, slope] }), palette.patinaTeal);
  for (const side of [-1, 1]) {
    mine.add(createRodGeometry([0.08, 0, z + side * 0.06], [0.08, 0.34, z + side * 0.05], 0.01, 4), palette.timberDark);
  }
}

/** An iron funnel on four legs, brimming with coal. */
function addHopper(mine: ModelAssembly): void {
  const [x, , z] = [0.31, 0, 0.1];
  mine.add(placed(createColumnGeometry(0.045, 0.13, 0.12, 4), { at: [x, 0.12, z], turn: [0, Math.PI / 4, 0] }), palette.iron);
  mine.add(placed(createBevelledBoxGeometry({ width: 0.19, height: 0.02, depth: 0.19 }, 0.004), { at: [x, 0.24, z] }), palette.brass, 'metal');
  mine.add(placed(createRockMassGeometry({ size: [0.08, 0.035, 0.08], seed: 62, flatBottom: true, pointCount: 16 }), { at: [x, 0.255, z] }), palette.coalBlack);
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      mine.add(createRodGeometry([x + sideX * 0.085, 0, z + sideZ * 0.085], [x + sideX * 0.075, 0.24, z + sideZ * 0.075], 0.009, 4), palette.ironDark);
    }
  }
}

function addCoalHeaps(mine: ModelAssembly): void {
  const heaps: readonly { at: Vec3; size: Vec3; seed: number }[] = [
    { at: [0.3, 0, 0.12], size: [0.06, 0.05, 0.05], seed: 63 },
    { at: [0.16, 0, 0.33], size: [0.13, 0.08, 0.09], seed: 64 },
    { at: [0.33, 0, 0.32], size: [0.08, 0.05, 0.07], seed: 65 },
    { at: [0.02, 0, 0.36], size: [0.03, 0.025, 0.03], seed: 66 },
    { at: [0.41, 0, 0.22], size: [0.025, 0.02, 0.025], seed: 67 },
  ];
  for (const heap of heaps) {
    mine.add(placed(createRockMassGeometry({ size: heap.size, seed: heap.seed, flatBottom: true, pointCount: 18 }), { at: heap.at }), palette.coalBlack);
  }
}

function createWindingWheel(): Group {
  const wheel = new ModelAssembly();
  addSpokedWheel(wheel, { radius: windingWheelRadius, spokeCount: 8, rimThickness: 0.016, rimColour: palette.brass, hubColour: palette.brassLight, axleAlongX: true });
  const group = wheel.buildGroup('winding wheel');
  group.position.set(...windingWheelCentre);
  return group;
}
