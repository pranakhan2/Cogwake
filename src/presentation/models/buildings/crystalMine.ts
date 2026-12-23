// The crystal mine: a cleft in the rock with great crystals standing in it,
// under a brass tripod whose geared wheel lets a miner's basket down on a
// cable. A small round-roofed sorting house stands behind, windows lit, and
// the day's crystal is packed point upward in straw-lined crates.

import { Group } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed, type Vec3 } from '../assembly/placement';
import { SpinningPart } from '../animation/SpinningPart';
import { SwingingPart } from '../animation/SwingingPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBallGeometry, createColumnGeometry, createDomeGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createCrystalGeometry } from '../parts/crystal';
import { addDoor } from '../parts/door';
import { addGasLamp } from '../parts/gasLamp';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';
import { createRockMassGeometry } from '../parts/rockMass';

const cleftCentre: Vec3 = [0.12, 0, 0.12];
const tripodHeight = 0.74;
const tripodFootReach = 0.27;
const tripodFootAngles: readonly number[] = [0.35, 2.45, 4.55];
const wheelRadius = 0.11;
const wheelRadiansPerSecond = 0.9;
const cableLength = 0.34;
const basketSwingRadians = 0.09;
const basketSwingSeconds = 3.6;

const houseCentre: Vec3 = [-0.24, 0, -0.24];
const houseRadius = 0.18;
const houseWallHeight = 0.26;

export function createCrystalMineModel(): GameModel {
  const mine = new ModelAssembly({ groundShadeHeight: 0.1, facetShadeVariation: 0.14, seed: 341 });
  addCleft(mine);
  addTripod(mine);
  addSortingHouse(mine);
  addCrateOfCrystal(mine, [-0.3, 0, 0.2], 342);
  addCrateOfCrystal(mine, [-0.16, 0, 0.36], 343);
  addGasLamp(mine, [0.4, 0, -0.32], 0.36);

  const wheel = createWheel();
  const basket = createBasket();
  const object = new Group();
  object.name = 'crystal mine';
  object.add(mine.buildGroup('crystal mine body'), wheel, basket);
  return createGameModel({ object, animators: [new SpinningPart(wheel, 'z', wheelRadiansPerSecond), new SwingingPart(basket, 'z', basketSwingRadians, basketSwingSeconds)] });
}

function addCleft(mine: ModelAssembly): void {
  const [x, , z] = cleftCentre;
  const rocks: readonly { readonly at: Vec3; readonly size: Vec3 }[] = [
    { at: [x - 0.17, -0.02, z + 0.03], size: [0.1, 0.1, 0.14] },
    { at: [x + 0.18, -0.02, z - 0.02], size: [0.1, 0.12, 0.13] },
    { at: [x + 0.02, -0.02, z - 0.17], size: [0.16, 0.13, 0.08] },
    { at: [x + 0.03, -0.02, z + 0.17], size: [0.13, 0.06, 0.07] },
  ];
  rocks.forEach((rock, index) => {
    mine.add(placed(createRockMassGeometry({ size: rock.size, seed: 344 + index, flatBottom: true, pointCount: 16 }), { at: rock.at }), index % 2 === 0 ? palette.rock : palette.stoneDark);
  });
  mine.add(placed(createColumnGeometry(0.15, 0.012, 0.15, 12), { at: [x, 0, z] }), palette.ironDark);
  const crystals: readonly { readonly at: Vec3; readonly height: number; readonly radius: number; readonly turn: Vec3; readonly violet: number }[] = [
    { at: [x - 0.08, 0, z - 0.07], height: 0.36, radius: 0.05, turn: [-0.12, 0, 0.2], violet: 0 },
    { at: [x + 0.09, 0, z - 0.08], height: 0.28, radius: 0.045, turn: [-0.15, 0.5, -0.28], violet: 0.35 },
    { at: [x + 0.12, 0, z + 0.07], height: 0.19, radius: 0.038, turn: [0.25, 0.2, -0.45], violet: 0.7 },
    { at: [x - 0.12, 0, z + 0.08], height: 0.16, radius: 0.034, turn: [0.3, 0.9, 0.5], violet: 0.55 },
  ];
  for (const crystal of crystals) {
    mine.add(placed(createCrystalGeometry(crystal.height, crystal.radius), { at: crystal.at, turn: crystal.turn }), mixOf(palette.aether, palette.aetherDeep, crystal.violet), 'metal');
  }
}

function addTripod(mine: ModelAssembly): void {
  const [x, , z] = cleftCentre;
  for (const angle of tripodFootAngles) {
    const foot: Vec3 = [x + Math.cos(angle) * tripodFootReach, 0, z + Math.sin(angle) * tripodFootReach];
    mine.add(createRodGeometry(foot, [x, tripodHeight, z], 0.017, 6), palette.brass, 'metal');
    mine.add(placed(createColumnGeometry(0.035, 0.025, 0.028, 8), { at: foot }), palette.stoneLight);
  }
  mine.add(placed(createBallGeometry(0.035, 1), { at: [x, tripodHeight, z] }), palette.brassLight, 'metal');
}

function addSortingHouse(mine: ModelAssembly): void {
  const [x, , z] = houseCentre;
  mine.add(placed(createColumnGeometry(houseRadius + 0.025, 0.04, houseRadius + 0.02, 14), { at: [x, 0, z] }), palette.stoneDark);
  mine.add(placed(createColumnGeometry(houseRadius, houseWallHeight, houseRadius * 0.97, 14), { at: [x, 0.04, z] }), palette.stoneLight);
  mine.add(placed(createColumnGeometry(houseRadius + 0.02, 0.022, houseRadius + 0.02, 14), { at: [x, 0.04 + houseWallHeight, z] }), palette.brass, 'metal');
  mine.add(placed(createDomeGeometry(houseRadius + 0.005, 14, 4), { at: [x, 0.055 + houseWallHeight, z] }), palette.patinaTeal, 'metal');
  mine.add(placed(createBallGeometry(0.025, 1), { at: [x, 0.07 + houseWallHeight + houseRadius, z] }), palette.brassLight, 'metal');
  addDoor(mine, { at: [x, 0.04, z + houseRadius - 0.006], facing: 'front', width: 0.09, height: 0.16, colour: palette.clothBlue });
  addGaslitWindow(mine, { at: [x + houseRadius - 0.004, 0.2, z], facing: 'right', width: 0.07, height: 0.09, hasArchedHead: true });
}

function addCrateOfCrystal(mine: ModelAssembly, at: Vec3, seed: number): void {
  const [x, y, z] = at;
  mine.add(placed(createBevelledBoxGeometry({ width: 0.15, height: 0.07, depth: 0.12 }, 0.006), { at: [x, y, z] }), palette.timberLight);
  mine.add(placed(createRockMassGeometry({ size: [0.06, 0.02, 0.045], seed, flatBottom: true, pointCount: 14 }), { at: [x, y + 0.068, z] }), palette.hay);
  for (const [offset, violet] of [[-0.035, 0], [0.005, 0.6], [0.04, 0.25]] as const) {
    mine.add(placed(createCrystalGeometry(0.085, 0.017), { at: [x + offset, y + 0.065, z + offset * 0.4], turn: [0.1, 0, -offset * 6] }), mixOf(palette.aether, palette.aetherDeep, violet), 'metal');
  }
}

/** The geared wheel the cable runs over, slung just below the tripod's head. */
function createWheel(): Group {
  const wheel = new ModelAssembly({ seed: 348 });
  wheel.add(createGearGeometry({ radius: wheelRadius, thickness: 0.03, toothCount: 12 }), palette.copper, 'metal');
  wheel.add(createRodGeometry([0, 0, -0.035], [0, 0, 0.035], 0.018, 8), palette.brassLight, 'metal');
  const group = wheel.buildGroup('winding wheel');
  group.position.set(cleftCentre[0], tripodHeight - wheelRadius - 0.03, cleftCentre[2]);
  return group;
}

/** Hangs from the wheel and sways a little; turns about the top of its cable. */
function createBasket(): Group {
  const basket = new ModelAssembly({ seed: 349 });
  basket.add(createRodGeometry([0, 0, 0], [0, -cableLength, 0], 0.006, 4), palette.ironDark);
  basket.add(placed(createColumnGeometry(0.045, 0.07, 0.06, 10), { at: [0, -cableLength - 0.07, 0] }), palette.timber);
  basket.add(placed(createCrystalGeometry(0.08, 0.02), { at: [0.01, -cableLength - 0.03, 0], turn: [0, 0, -0.2] }), palette.aether, 'metal');
  const group = basket.buildGroup('basket');
  group.position.set(cleftCentre[0], tripodHeight - wheelRadius - 0.03, cleftCentre[2] + 0.03);
  return group;
}
