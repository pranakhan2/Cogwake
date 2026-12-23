// The copper mine: a tall stone engine house with a roof gone green, and a
// great copper beam that nods out of its front wall, working the pump rod
// down the shaft below. A round brick stack smokes at the corner, and green
// ore is heaped beside a chute.

import { Group } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed, type Vec3 } from '../assembly/placement';
import { SmokePlume } from '../animation/SmokePlume';
import { SwingingPart } from '../animation/SwingingPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createColumnGeometry, createDiscGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addSmokestack } from '../parts/chimney';
import { addDoor } from '../parts/door';
import { addFoundation } from '../parts/foundation';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createRockMassGeometry } from '../parts/rockMass';

const plinthHeight = 0.04;
const houseCentre: Vec3 = [-0.08, 0, -0.24];
const houseWidth = 0.32;
const houseDepth = 0.28;
const houseWallHeight = 0.5;
const houseFrontZ = houseCentre[2] + houseDepth / 2;

/** The beam rocks on the sill of the open front wall. */
const beamPivot: Vec3 = [houseCentre[0], plinthHeight + 0.42, houseFrontZ + 0.02];
const beamReachOut = 0.27;
const beamReachIn = 0.16;
const beamSwingRadians = 0.16;
const secondsPerStroke = 4.2;
const shaftCentre: Vec3 = [houseCentre[0], 0, beamPivot[2] + beamReachOut];
const pumpRodLength = 0.4;

export function createCopperMineModel(): GameModel {
  const mine = new ModelAssembly({ groundShadeHeight: 0.1, seed: 311 });
  addEngineHouse(mine);
  addShaftCollar(mine);
  addOreChute(mine);
  addOreHeaps(mine);
  const stackTop = addSmokestack(mine, { at: [houseCentre[0] + houseWidth / 2 + 0.07, 0, houseCentre[2] - 0.06], height: 0.86, width: 0.12, colour: palette.brick });

  const pumpRod = createPumpRod();
  const beam = createBeam();
  beam.add(pumpRod);
  const smoke = new SmokePlume({
    vents: [stackTop],
    puffRadius: 0.05,
    riseHeight: 0.5,
    lifetimeSeconds: 3.2,
    colour: palette.smokeDark,
    fadeColour: palette.smokeLight,
    puffsPerVent: 8,
  });

  const object = new Group();
  object.name = 'copper mine';
  object.add(mine.buildGroup('copper mine body'), beam, smoke.mesh);
  // The rod swings back as far as the beam swings out, so it always hangs straight down the shaft.
  const animators = [new SwingingPart(beam, 'x', beamSwingRadians, secondsPerStroke), new SwingingPart(pumpRod, 'x', -beamSwingRadians, secondsPerStroke), smoke];
  return createGameModel({ object, animators });
}

function addEngineHouse(mine: ModelAssembly): void {
  const [x, , z] = houseCentre;
  addFoundation(mine, { width: houseWidth + 0.04, depth: houseDepth + 0.04, height: plinthHeight, centreX: x, centreZ: z });
  mine.add(placed(createBevelledBoxGeometry({ width: houseWidth, height: houseWallHeight, depth: houseDepth }, 0.012), { at: [x, plinthHeight, z] }), mixOf(palette.rock, palette.rustRock, 0.35));
  for (const height of [0.17, 0.34]) {
    mine.add(placed(createBevelledBoxGeometry({ width: houseWidth + 0.01, height: 0.014, depth: houseDepth + 0.01 }, 0.003), { at: [x, plinthHeight + height, z] }), palette.stoneDark);
  }
  addGableRoof(mine, {
    centreX: x,
    centreZ: z,
    eavesHeight: plinthHeight + houseWallHeight,
    length: houseDepth,
    span: houseWidth,
    rise: 0.15,
    overhang: 0.035,
    roofColour: palette.patinaTeal,
    gableColour: palette.rustRock,
    ridgeRunsFrontToBack: true,
  });
  addDoor(mine, { at: [x - 0.08, plinthHeight, houseFrontZ], facing: 'front', width: 0.08, height: 0.15, colour: palette.ironDark });
  addGaslitWindow(mine, { at: [x + 0.08, plinthHeight + 0.21, houseFrontZ], facing: 'front', width: 0.07, height: 0.1, hasArchedHead: true, frameColour: palette.ironDark });
  addGaslitWindow(mine, { at: [x + houseWidth / 2, plinthHeight + 0.4, z + 0.05], facing: 'right', width: 0.07, height: 0.11, hasArchedHead: true, frameColour: palette.ironDark });
  // The dark opening the beam comes out of, and the sill it rocks on.
  mine.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.17, depth: 0.012 }, 0.004), { at: [x, beamPivot[1] - 0.05, houseFrontZ] }), palette.ironDark);
  mine.add(placed(createBevelledBoxGeometry({ width: 0.17, height: 0.035, depth: 0.07 }, 0.006), { at: [x, beamPivot[1] - 0.07, houseFrontZ + 0.02] }), palette.stoneLight);
  for (const side of [-1, 1]) {
    mine.add(placed(createBevelledBoxGeometry({ width: 0.022, height: 0.06, depth: 0.045 }, 0.005), { at: [x + side * 0.045, beamPivot[1] - 0.035, beamPivot[2]] }), palette.brass, 'metal');
  }
}

/** A round collar of stone with a ladder's head showing at the edge of the dark. */
function addShaftCollar(mine: ModelAssembly): void {
  const [x, , z] = shaftCentre;
  mine.add(placed(createColumnGeometry(0.12, 0.06, 0.105, 12), { at: [x, 0, z] }), palette.stoneLight);
  mine.add(placed(createDiscGeometry(0.08, 0.01, 12), { at: [x, 0.062, z], turn: [Math.PI / 2, 0, 0] }), palette.ironDark);
  for (const side of [-1, 1]) {
    mine.add(createRodGeometry([x + 0.055, 0.05, z + side * 0.022], [x + 0.075, 0.15, z + side * 0.022], 0.006, 4), palette.timberLight);
  }
  mine.add(createRodGeometry([x + 0.068, 0.115, z - 0.022], [x + 0.068, 0.115, z + 0.022], 0.005, 4), palette.timberLight);
}

/** A timber chute on trestles, from the shaft's lip down to the ore heap. */
function addOreChute(mine: ModelAssembly): void {
  const [x, , z] = shaftCentre;
  const top: Vec3 = [x + 0.14, 0.17, z];
  const foot: Vec3 = [x + 0.36, 0.07, z];
  for (const side of [-1, 0, 1]) {
    mine.add(createRodGeometry([top[0], top[1] + Math.abs(side) * 0.02, top[2] + side * 0.03], [foot[0], foot[1] + Math.abs(side) * 0.02, foot[2] + side * 0.03], 0.012, 4), side === 0 ? palette.timber : palette.timberLight);
  }
  for (const side of [-1, 1]) {
    mine.add(createRodGeometry([top[0] + 0.02, 0, z + side * 0.05], [top[0] + 0.02, 0.16, z + side * 0.025], 0.01, 4), palette.timberDark);
    mine.add(createRodGeometry([foot[0] - 0.04, 0, z + side * 0.045], [foot[0] - 0.04, 0.09, z + side * 0.025], 0.01, 4), palette.timberDark);
  }
}

function addOreHeaps(mine: ModelAssembly): void {
  const heaps: readonly { at: Vec3; size: Vec3; seed: number }[] = [
    { at: [0.33, 0, 0.2], size: [0.13, 0.085, 0.11], seed: 312 },
    { at: [0.36, 0, 0.04], size: [0.08, 0.055, 0.075], seed: 313 },
    { at: [0.24, 0, 0.34], size: [0.07, 0.045, 0.06], seed: 314 },
    { at: [0.12, 0, 0.38], size: [0.03, 0.024, 0.028], seed: 315 },
  ];
  heaps.forEach((heap, index) => {
    const colour = index % 2 === 0 ? palette.copperGreen : mixOf(palette.copperGreen, palette.copper, 0.6);
    mine.add(placed(createRockMassGeometry({ size: heap.size, seed: heap.seed, flatBottom: true, pointCount: 18 }), { at: heap.at }), colour);
  });
}

/** The beam, turning about the origin of its own group: deep at the middle, tapering to its ends. */
function createBeam(): Group {
  const beam = new ModelAssembly({ seed: 316 });
  const middle = { width: 0.04, height: 0.075, depth: 0.16 };
  beam.add(placed(createBevelledBoxGeometry(middle, 0.008), { at: [0, -middle.height / 2, 0] }), palette.copper, 'metal');
  for (const [from, to] of [[0.05, beamReachOut], [-0.05, -beamReachIn]] as const) {
    for (const edge of [-1, 1]) {
      beam.add(createRodGeometry([0, edge * 0.028, from], [0, edge * 0.008, to], 0.014, 4), palette.copper, 'metal');
    }
  }
  beam.add(createRodGeometry([-0.055, 0, 0], [0.055, 0, 0], 0.013, 6), palette.brassLight, 'metal');
  beam.add(placed(createBevelledBoxGeometry({ width: 0.05, height: 0.05, depth: 0.035 }, 0.006), { at: [0, -0.025, beamReachOut] }), palette.brass, 'metal');
  const group = beam.buildGroup('beam');
  group.position.set(...beamPivot);
  return group;
}

/** Hangs from the beam's outer end into the shaft. */
function createPumpRod(): Group {
  const rod = new ModelAssembly({ seed: 317 });
  rod.add(createRodGeometry([0, 0, 0], [0, -pumpRodLength, 0], 0.011, 6), palette.iron, 'metal');
  for (const height of [-0.1, -0.2]) {
    rod.add(placed(createBevelledBoxGeometry({ width: 0.034, height: 0.02, depth: 0.034 }, 0.004), { at: [0, height, 0] }), palette.brass, 'metal');
  }
  const group = rod.buildGroup('pump rod');
  group.position.set(0, 0, beamReachOut);
  return group;
}
