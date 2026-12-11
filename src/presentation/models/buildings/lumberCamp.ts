// The lumber camp: a log cabin with a plank roof, a sawbench whose circular
// saw whirls while timber is cut, a little steam donkey engine puffing away
// and driving the saw from its flywheel, and a pile of fresh logs.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createDiscGeometry, createRodGeometry } from '../parts/basicSolids';
import { addBoiler } from '../parts/boiler';
import { addSmokestack } from '../parts/chimney';
import { addDoor } from '../parts/door';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';
import { addLog, addLogPile } from '../parts/log';
import { addSpokedWheel } from '../parts/spokedWheel';

const cabinWidth = 0.44;
const cabinDepth = 0.32;
const cabinCentre: Vec3 = [-0.17, 0, -0.22];
const logRadius = 0.028;
const logCourses = 6;
const cabinWallHeight = logRadius * 2 * logCourses * 0.9;

const benchHeight = 0.12;
const sawCentre: Vec3 = [0.18, benchHeight + 0.045, 0.2];
const flywheelCentre: Vec3 = [0.3, 0.1, -0.08];

export function createLumberCampModel(): GameModel {
  const camp = new ModelAssembly({ groundShadeHeight: 0.1, seed: 13 });
  addLogCabin(camp);
  addSawbench(camp);
  const stackTop = addSteamDonkeyEngine(camp);
  addLogPile(camp, [-0.2, 0, 0.22], 0.36, 0.035, 3);
  addStumpWithAxe(camp, [0.38, 0, 0.38]);
  addStumpWithAxe(camp, [-0.4, 0, -0.42]);

  const sawBlade = createSawBlade();
  const flywheel = createFlywheel();
  const smoke = new SmokePlume({
    vents: [stackTop],
    puffRadius: 0.04,
    riseHeight: 0.45,
    lifetimeSeconds: 2.4,
    colour: palette.smokeLight,
    fadeColour: palette.steamWhite,
    puffsPerVent: 8,
  });

  const object = new Group();
  object.name = 'lumber camp';
  object.add(camp.buildGroup('lumber camp body'), sawBlade, flywheel, smoke.mesh);
  return createGameModel({
    object,
    animators: [new SpinningPart(sawBlade, 'z', -14), new SpinningPart(flywheel, 'x', 5), smoke],
  });
}

function addLogCabin(camp: ModelAssembly): void {
  const [x, , z] = cabinCentre;
  camp.add(placed(createBevelledBoxGeometry({ width: cabinWidth, height: 0.04, depth: cabinDepth }, 0.01), { at: [x, -0.02, z] }), palette.stoneDark);
  camp.add(placed(createBevelledBoxGeometry({ width: cabinWidth - 0.04, height: cabinWallHeight, depth: cabinDepth - 0.04 }, 0.01), { at: [x, 0.02, z] }), palette.timber);
  for (let course = 0; course < logCourses; course += 1) {
    const height = 0.02 + logRadius + course * logRadius * 2 * 0.9;
    // Courses alternate so the logs cross at the corners, as a real cabin's do.
    const overhang = course % 2 === 0 ? 0.03 : 0.015;
    for (const sideZ of [-1, 1]) {
      const wallZ = z + sideZ * (cabinDepth / 2 - logRadius);
      addLog(camp, [x - cabinWidth / 2 - overhang, height, wallZ], [x + cabinWidth / 2 + overhang, height, wallZ], logRadius);
    }
    for (const sideX of [-1, 1]) {
      const wallX = x + sideX * (cabinWidth / 2 - logRadius);
      addLog(camp, [wallX, height + logRadius * 0.9, z - cabinDepth / 2 - overhang * 0.5], [wallX, height + logRadius * 0.9, z + cabinDepth / 2 + overhang * 0.5], logRadius);
    }
  }
  const eavesHeight = 0.02 + cabinWallHeight + logRadius;
  addGableRoof(camp, {
    centreX: x,
    centreZ: z,
    eavesHeight,
    length: cabinWidth,
    span: cabinDepth,
    rise: 0.15,
    overhang: 0.05,
    roofColour: palette.timberLight,
    gableColour: palette.timber,
    thickness: 0.035,
  });
  const frontZ = z + cabinDepth / 2 + 0.005;
  addDoor(camp, { at: [x - 0.09, 0.02, frontZ], facing: 'front', width: 0.08, height: 0.16, colour: palette.timberDark });
  addGaslitWindow(camp, { at: [x + 0.09, 0.16, frontZ], facing: 'front', width: 0.08, height: 0.07, frameColour: palette.timberDark });
  addSawBladeSign(camp, [x + cabinWidth / 2 + 0.008, eavesHeight + 0.05, z]);
}

/** A spare saw blade hung on the gable as a trade sign. */
function addSawBladeSign(camp: ModelAssembly, at: Vec3): void {
  const facingRight: Vec3 = [0, Math.PI / 2, 0];
  camp.add(placed(createGearGeometry({ radius: 0.045, toothCount: 14, thickness: 0.008, toothDepth: 0.12 }), { at, turn: facingRight }), palette.stoneLight, 'metal');
  camp.add(placed(createDiscGeometry(0.01, 0.012, 6), { at, turn: facingRight }), palette.brass, 'metal');
}

function addSawbench(camp: ModelAssembly): void {
  const [x, , z] = sawCentre;
  const benchLength = 0.36;
  camp.add(placed(createBevelledBoxGeometry({ width: benchLength, height: 0.025, depth: 0.12 }, 0.006), { at: [x, benchHeight - 0.025, z] }), palette.timberLight);
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      camp.add(placed(createBevelledBoxGeometry({ width: 0.02, height: benchHeight - 0.025, depth: 0.02 }, 0.004), { at: [x + sideX * 0.15, 0, z + sideZ * 0.045] }), palette.timberDark);
    }
  }
  // The blade spins in a slot cut through the bench; a half-sawn log rides on it.
  addLog(camp, [x - 0.17, benchHeight + 0.03, z - 0.03], [x - 0.045, benchHeight + 0.03, z - 0.03], 0.03);
  camp.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.05, depth: 0.03 }, 0.006), { at: [x, benchHeight - 0.01, z - 0.06] }), palette.iron);
  camp.add(placed(createColumnGeometry(0.015, 0.012, 0.015, 8), { at: [x, sawCentre[1] - 0.005, z - 0.075], turn: [Math.PI / 2, 0, 0] }), palette.brass, 'metal');
  camp.add(placed(createBevelledBoxGeometry({ width: 0.1, height: 0.01, depth: 0.07 }, 0.003), { at: [x + 0.11, benchHeight, z] }), palette.sand);
}

/** A small upright boiler with a tall stack and a flywheel: the camp's steam donkey. */
function addSteamDonkeyEngine(camp: ModelAssembly): Vec3 {
  const [x, , z] = flywheelCentre;
  camp.add(placed(createBevelledBoxGeometry({ width: 0.24, height: 0.03, depth: 0.16 }, 0.008), { at: [x - 0.02, 0, z] }), palette.timberDark);
  addBoiler(camp, { centre: [x - 0.06, 0.13, z], radius: 0.06, length: 0.2, lies: 'upright', colour: palette.copper, bandCount: 2 });
  const stackTop = addSmokestack(camp, { at: [x - 0.06, 0.24, z], height: 0.2, width: 0.035, colour: palette.ironDark });
  // Flywheel bearings.
  for (const side of [-1, 1]) {
    camp.add(placed(createBevelledBoxGeometry({ width: 0.02, height: 0.1, depth: 0.02 }, 0.004), { at: [x + 0.05 + side * 0.035, 0.03, z] }), palette.iron);
  }
  camp.add(createRodGeometry([x + 0.005, 0.1, z], [x + 0.095, 0.1, z], 0.008, 6), palette.brass, 'metal');
  // The drive belt from the flywheel to the saw's pulley.
  camp.add(createRodGeometry([x + 0.06, 0.16, z + 0.02], [sawCentre[0] + 0.01, sawCentre[1] - 0.005, sawCentre[2] - 0.075], 0.006, 4), palette.ironDark);
  return stackTop;
}

function addStumpWithAxe(camp: ModelAssembly, at: Vec3): void {
  const [x, y, z] = at;
  camp.add(placed(createColumnGeometry(0.04, 0.05, 0.035, 7), { at }), palette.timberDark);
  camp.add(placed(createDiscGeometry(0.033, 0.004, 7), { at: [x, y + 0.05, z], turn: [Math.PI / 2, 0, 0] }), palette.sand);
  camp.add(createRodGeometry([x, y + 0.05, z], [x + 0.035, y + 0.11, z + 0.02], 0.005, 4), palette.timberLight);
  camp.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.022, depth: 0.006 }, 0.002), { at: [x - 0.006, y + 0.045, z], turn: [0, 0.5, -0.6] }), palette.iron);
}

function createSawBlade(): Group {
  const blade = new ModelAssembly();
  blade.add(createGearGeometry({ radius: 0.075, toothCount: 18, thickness: 0.008, toothDepth: 0.12 }), palette.stoneLight, 'metal');
  blade.add(createDiscGeometry(0.02, 0.016, 8), palette.brass, 'metal');
  const group = blade.buildGroup('saw blade');
  group.position.set(...sawCentre);
  return group;
}

function createFlywheel(): Group {
  const flywheel = new ModelAssembly();
  addSpokedWheel(flywheel, { radius: 0.07, spokeCount: 6, rimThickness: 0.012, rimColour: palette.ironDark, hubColour: palette.brass, axleAlongX: true });
  const group = flywheel.buildGroup('flywheel');
  group.position.set(flywheelCentre[0] + 0.1, 0.1, flywheelCentre[2]);
  return group;
}
