// The iron mine: a riveted iron headframe over the shaft, crowned by a big
// copper winding wheel that turns while ore is raised; a stone engine house
// behind with a smoking chimney that hauls the cable; a rust-red ore heap
// and a loaded mine cart on a short run of rails.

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
import { addBrickChimney } from '../parts/chimney';
import { addDoor } from '../parts/door';
import { addFoundation } from '../parts/foundation';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { addSpokedWheel } from '../parts/spokedWheel';
import { createRockMassGeometry } from '../parts/rockMass';

const shaftCentre: Vec3 = [-0.12, 0, 0.12];
const headframeHeight = 0.62;
const windingWheelRadius = 0.12;
const windingWheelCentre: Vec3 = [shaftCentre[0], headframeHeight + 0.02, shaftCentre[2]];
const engineHouseCentre: Vec3 = [0.12, 0, -0.27];
const engineHouseWidth = 0.4;
const engineHouseDepth = 0.28;
const engineHouseWallHeight = 0.26;
const plinthHeight = 0.04;

export function createIronMineModel(): GameModel {
  const mine = new ModelAssembly({ groundShadeHeight: 0.1, seed: 37 });
  addShaftCollar(mine);
  addHeadframe(mine);
  const chimneyTop = addEngineHouse(mine);
  addWindingCable(mine);
  addOreHeap(mine);
  addMineCartOnRails(mine);

  const windingWheel = createWindingWheel();
  const smoke = new SmokePlume({
    vents: [chimneyTop],
    puffRadius: 0.05,
    riseHeight: 0.5,
    lifetimeSeconds: 3,
    colour: palette.smokeDark,
    fadeColour: palette.smokeLight,
    puffsPerVent: 8,
  });

  const object = new Group();
  object.name = 'iron mine';
  object.add(mine.buildGroup('iron mine body'), windingWheel, smoke.mesh);
  return createGameModel({ object, animators: [new SpinningPart(windingWheel, 'x', 2.6), smoke] });
}

function addShaftCollar(mine: ModelAssembly): void {
  const [x, , z] = shaftCentre;
  mine.add(placed(createBevelledBoxGeometry({ width: 0.26, height: 0.05, depth: 0.24 }, 0.012), { at: [x, -0.01, z] }), palette.stoneLight);
  mine.add(placed(createBevelledBoxGeometry({ width: 0.15, height: 0.006, depth: 0.13 }, 0.002), { at: [x, 0.04, z] }), palette.ironDark);
  // The cage that rides the shaft, waiting at the top.
  mine.add(placed(createBevelledBoxGeometry({ width: 0.1, height: 0.12, depth: 0.09 }, 0.008), { at: [x, 0.045, z] }), palette.timber);
  mine.add(placed(createBevelledBoxGeometry({ width: 0.11, height: 0.015, depth: 0.1 }, 0.004), { at: [x, 0.165, z] }), palette.brass, 'metal');
}

function addHeadframe(mine: ModelAssembly): void {
  const [x, , z] = shaftCentre;
  const footSpreadX = 0.12;
  const footSpreadZ = 0.11;
  const top = headframeHeight;
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      mine.add(createRodGeometry([x + sideX * footSpreadX, 0, z + sideZ * footSpreadZ], [x + sideX * 0.05, top, z + sideZ * 0.03], 0.012, 4), palette.iron);
      mine.add(placed(createBevelledBoxGeometry({ width: 0.04, height: 0.03, depth: 0.04 }, 0.006), { at: [x + sideX * footSpreadX, 0, z + sideZ * footSpreadZ] }), palette.stoneDark);
    }
    // A back strut leans towards the engine house to take the cable's pull.
    mine.add(createRodGeometry([x + sideX * 0.07, 0, z - 0.3], [x + sideX * 0.05, top - 0.02, z - 0.02], 0.01, 4), palette.iron);
  }
  for (const share of [0.3, 0.6]) {
    const height = top * share;
    const spreadX = footSpreadX + (0.05 - footSpreadX) * share;
    const spreadZ = footSpreadZ + (0.03 - footSpreadZ) * share;
    for (const sideZ of [-1, 1]) {
      mine.add(createRodGeometry([x - spreadX, height, z + sideZ * spreadZ], [x + spreadX, height, z + sideZ * spreadZ], 0.006, 4), palette.brass, 'metal');
    }
    for (const sideX of [-1, 1]) {
      mine.add(createRodGeometry([x + sideX * spreadX, height, z - spreadZ], [x + sideX * spreadX, height, z + spreadZ], 0.006, 4), palette.brass, 'metal');
    }
  }
  // The head: a platform and bearings for the winding wheel's axle.
  mine.add(placed(createBevelledBoxGeometry({ width: 0.14, height: 0.025, depth: 0.1 }, 0.006), { at: [x, top - 0.02, z] }), palette.ironDark);
  for (const sideX of [-1, 1]) {
    mine.add(placed(createBevelledBoxGeometry({ width: 0.02, height: 0.04, depth: 0.03 }, 0.004), { at: [x + sideX * 0.04, top, z] }), palette.brass, 'metal');
  }
  mine.add(createRodGeometry([x - 0.05, windingWheelCentre[1], z], [x + 0.05, windingWheelCentre[1], z], 0.008, 6), palette.brassLight, 'metal');
}

function addEngineHouse(mine: ModelAssembly): Vec3 {
  const [x, , z] = engineHouseCentre;
  addFoundation(mine, { width: engineHouseWidth + 0.04, depth: engineHouseDepth + 0.04, height: plinthHeight, centreX: x, centreZ: z });
  mine.add(placed(createBevelledBoxGeometry({ width: engineHouseWidth, height: engineHouseWallHeight, depth: engineHouseDepth }, 0.012), { at: [x, plinthHeight, z] }), palette.rock);
  for (const height of [0.09, 0.18]) {
    mine.add(placed(createBevelledBoxGeometry({ width: engineHouseWidth + 0.008, height: 0.01, depth: engineHouseDepth + 0.008 }, 0.003), { at: [x, plinthHeight + height, z] }), palette.stoneDark);
  }
  const eavesHeight = plinthHeight + engineHouseWallHeight;
  addGableRoof(mine, {
    centreX: x,
    centreZ: z,
    eavesHeight,
    length: engineHouseWidth,
    span: engineHouseDepth,
    rise: 0.13,
    overhang: 0.035,
    roofColour: palette.roofSlate,
    gableColour: palette.rock,
  });
  const frontZ = z + engineHouseDepth / 2;
  addDoor(mine, { at: [x + 0.1, plinthHeight, frontZ], facing: 'front', width: 0.08, height: 0.16, colour: palette.ironDark });
  addGaslitWindow(mine, { at: [x - 0.06, plinthHeight + 0.15, frontZ], facing: 'front', width: 0.08, height: 0.11, hasArchedHead: true, frameColour: palette.ironDark });
  addGaslitWindow(mine, { at: [x + engineHouseWidth / 2, plinthHeight + 0.15, z], facing: 'right', width: 0.07, height: 0.1, hasArchedHead: true, frameColour: palette.ironDark });
  return addBrickChimney(mine, { at: [x + 0.14, eavesHeight - 0.05, z - 0.06], height: 0.36, width: 0.08, colour: palette.brick });
}

function addWindingCable(mine: ModelAssembly): void {
  const [wheelX, wheelY, wheelZ] = windingWheelCentre;
  const drumAt: Vec3 = [wheelX, plinthHeight + 0.2, engineHouseCentre[2] + engineHouseDepth / 2];
  mine.add(createRodGeometry([wheelX, wheelY + windingWheelRadius - 0.01, wheelZ], drumAt, 0.003, 3), palette.ironDark);
  mine.add(createRodGeometry([wheelX, wheelY, wheelZ + windingWheelRadius - 0.01], [wheelX, 0.18, wheelZ + windingWheelRadius - 0.01], 0.003, 3), palette.ironDark);
  mine.add(placed(createDiscGeometry(0.03, 0.03, 8), { at: drumAt }), palette.brass, 'metal');
}

function addOreHeap(mine: ModelAssembly): void {
  const heaps: readonly { at: Vec3; size: Vec3; seed: number }[] = [
    { at: [0.26, 0, 0.18], size: [0.12, 0.07, 0.1], seed: 41 },
    { at: [0.34, 0, 0.06], size: [0.07, 0.05, 0.07], seed: 43 },
  ];
  for (const heap of heaps) {
    mine.add(placed(createRockMassGeometry({ size: heap.size, seed: heap.seed, flatBottom: true, pointCount: 18 }), { at: heap.at }), palette.oreRust);
  }
  for (const [x, z, seed] of [[0.18, 0.3, 47], [0.38, 0.26, 49], [0.15, 0.08, 51]] as const) {
    mine.add(placed(createRockMassGeometry({ size: [0.025, 0.02, 0.022], seed, flatBottom: true, pointCount: 8 }), { at: [x, 0, z] }), palette.oreRust);
  }
}

function addMineCartOnRails(mine: ModelAssembly): void {
  const railZ = 0.36;
  for (const side of [-1, 1]) {
    mine.add(createRodGeometry([-0.42, 0.012, railZ + side * 0.035], [0.1, 0.012, railZ + side * 0.035], 0.006, 4), palette.iron);
  }
  for (let sleeper = 0; sleeper < 6; sleeper += 1) {
    mine.add(placed(createBevelledBoxGeometry({ width: 0.025, height: 0.01, depth: 0.11 }, 0.003), { at: [-0.4 + sleeper * 0.095, 0, railZ] }), palette.timberDark);
  }
  const cartX = -0.12;
  mine.add(placed(createColumnGeometry(0.055, 0.06, 0.075, 4), { at: [cartX, 0.035, railZ], turn: [0, Math.PI / 4, 0], scale: [1.2, 1, 0.8] }), palette.iron);
  mine.add(placed(createRockMassGeometry({ size: [0.06, 0.03, 0.04], seed: 53, pointCount: 12 }), { at: [cartX, 0.095, railZ] }), palette.oreRust);
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      mine.add(placed(createDiscGeometry(0.018, 0.01, 8), { at: [cartX + sideX * 0.04, 0.025, railZ + sideZ * 0.04] }), palette.ironDark);
    }
  }
}

function createWindingWheel(): Group {
  const wheel = new ModelAssembly();
  addSpokedWheel(wheel, { radius: windingWheelRadius, spokeCount: 8, rimThickness: 0.014, rimColour: palette.copper, hubColour: palette.brassLight, axleAlongX: true });
  const group = wheel.buildGroup('winding wheel');
  group.position.set(...windingWheelCentre);
  return group;
}
