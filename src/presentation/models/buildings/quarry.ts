// The quarry: a grey crag cut back into pale stone terraces, a timber
// derrick that swings cut blocks off the face while work goes on, a steam
// winch puffing beside it and neat stacks of dressed stone ready to haul.

import { Group } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import { SwingingPart } from '../animation/SwingingPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createRodGeometry } from '../parts/basicSolids';
import { addBoiler } from '../parts/boiler';
import { addSmokestack } from '../parts/chimney';
import { createGearGeometry } from '../parts/gear';
import { createRockMassGeometry } from '../parts/rockMass';

const derrickFoot: Vec3 = [0.16, 0, 0.08];
const derrickMastHeight = 0.48;
const winchGearCentre: Vec3 = [0.33, 0.12, -0.02];

export function createQuarryModel(): GameModel {
  const quarry = new ModelAssembly({ groundShadeHeight: 0.08, seed: 17 });
  addCragWithCutTerraces(quarry);
  addDressedStoneStacks(quarry);
  addGravelHeap(quarry, [-0.06, 0, 0.3]);
  const stackTop = addSteamWinch(quarry);
  addDerrickFooting(quarry);

  const derrick = createSlewingDerrick();
  const winchGear = createWinchGear();
  const smoke = new SmokePlume({
    vents: [stackTop],
    puffRadius: 0.04,
    riseHeight: 0.45,
    lifetimeSeconds: 2.6,
    colour: palette.smokeLight,
    fadeColour: palette.steamWhite,
    puffsPerVent: 8,
  });

  const object = new Group();
  object.name = 'quarry';
  object.add(quarry.buildGroup('quarry body'), derrick, winchGear, smoke.mesh);
  return createGameModel({
    object,
    animators: [new SwingingPart(derrick, 'y', 0.7, 6), new SpinningPart(winchGear, 'z', 3), smoke],
    spinUpRate: 1,
  });
}

/** A rocky hill at the back, cut away in pale stepped terraces towards the front. */
function addCragWithCutTerraces(quarry: ModelAssembly): void {
  const crags: readonly { at: Vec3; size: Vec3; seed: number }[] = [
    { at: [-0.18, 0, -0.33], size: [0.22, 0.26, 0.13], seed: 3 },
    { at: [0.14, 0, -0.35], size: [0.2, 0.21, 0.11], seed: 5 },
    { at: [-0.37, 0, -0.12], size: [0.08, 0.15, 0.16], seed: 8 },
    { at: [0.35, 0, -0.28], size: [0.09, 0.12, 0.1], seed: 9 },
  ];
  for (const crag of crags) {
    const colour = mixOf(palette.rock, palette.stoneDark, (crag.seed % 3) * 0.25);
    quarry.add(placed(createRockMassGeometry({ size: crag.size, seed: crag.seed, flatBottom: true, pointCount: 30 }), { at: crag.at }), colour);
  }
  // Freshly cut steps show pale stone where blocks have been taken out.
  const terraces: readonly { at: Vec3; width: number; depth: number; height: number }[] = [
    { at: [-0.08, 0, -0.24], width: 0.56, depth: 0.12, height: 0.27 },
    { at: [-0.1, 0, -0.14], width: 0.5, depth: 0.1, height: 0.17 },
    { at: [-0.12, 0, -0.05], width: 0.42, depth: 0.09, height: 0.08 },
  ];
  terraces.forEach((terrace, step) => {
    const colour = step % 2 === 0 ? palette.stoneLight : mixOf(palette.stoneLight, palette.cream, 0.5);
    quarry.add(placed(createBevelledBoxGeometry({ width: terrace.width, height: terrace.height, depth: terrace.depth }, 0.014), { at: terrace.at, turn: [0, (step - 1) * 0.04, 0] }), colour);
  });
}

function addDressedStoneStacks(quarry: ModelAssembly): void {
  const blockSize = 0.075;
  const stacks: readonly { at: Vec3; layers: number }[] = [
    { at: [-0.32, 0, 0.27], layers: 2 },
    { at: [-0.32, 0, 0.27 - blockSize * 1.1], layers: 1 },
    { at: [-0.32 + blockSize * 1.1, 0, 0.27], layers: 1 },
  ];
  for (const stack of stacks) {
    for (let layer = 0; layer < stack.layers; layer += 1) {
      const [x, , z] = stack.at;
      const block = createBevelledBoxGeometry({ width: blockSize, height: blockSize * 0.8, depth: blockSize }, 0.008);
      quarry.add(placed(block, { at: [x, layer * blockSize * 0.8, z], turn: [0, layer * 0.15, 0] }), layer % 2 === 0 ? palette.stoneLight : palette.cream);
    }
  }
}

function addGravelHeap(quarry: ModelAssembly, at: Vec3): void {
  quarry.add(placed(createRockMassGeometry({ size: [0.09, 0.05, 0.06], seed: 31, flatBottom: true, pointCount: 18 }), { at }), mixOf(palette.rock, palette.stoneLight, 0.4));
}

function addSteamWinch(quarry: ModelAssembly): Vec3 {
  const [x, , z] = winchGearCentre;
  quarry.add(placed(createBevelledBoxGeometry({ width: 0.16, height: 0.03, depth: 0.22 }, 0.008), { at: [x - 0.02, 0, z + 0.03] }), palette.timberDark);
  addBoiler(quarry, { centre: [x - 0.03, 0.09, z + 0.07], radius: 0.05, length: 0.16, lies: 'alongZ', colour: palette.copper, bandCount: 2 });
  const stackTop = addSmokestack(quarry, { at: [x - 0.03, 0.13, z + 0.13], height: 0.16, width: 0.03 });
  quarry.add(createRodGeometry([x - 0.06, winchGearCentre[1], z], [x + 0.03, winchGearCentre[1], z], 0.01, 6), palette.ironDark);
  quarry.add(placed(createColumnGeometry(0.03, 0.07, 0.03, 10), { at: [x - 0.06, winchGearCentre[1], z], turn: [0, 0, Math.PI / 2] }), palette.timber);
  // The winch line runs up to the derrick's mast head.
  quarry.add(createRodGeometry([x - 0.08, winchGearCentre[1], z], [derrickFoot[0], derrickMastHeight - 0.02, derrickFoot[2]], 0.003, 3), palette.ironDark);
  return stackTop;
}

function addDerrickFooting(quarry: ModelAssembly): void {
  const [x, y, z] = derrickFoot;
  quarry.add(placed(createColumnGeometry(0.055, 0.035, 0.045, 8), { at: [x, y, z] }), palette.stoneDark);
  // A short timber tripod braces the mast's foot.
  for (let strut = 0; strut < 3; strut += 1) {
    const angle = (strut / 3) * Math.PI * 2 + 0.4;
    quarry.add(createRodGeometry([x + Math.cos(angle) * 0.1, 0, z + Math.sin(angle) * 0.1], [x, 0.16, z], 0.008, 4), palette.timberDark);
  }
}

/** Mast and boom turn together; the boom reaches out and holds a stone block on its line. */
function createSlewingDerrick(): Group {
  const derrick = new ModelAssembly({ seed: 19 });
  derrick.add(placed(createBevelledBoxGeometry({ width: 0.04, height: derrickMastHeight, depth: 0.04 }, 0.008), { at: [0, 0.03, 0] }), palette.timber);
  derrick.add(placed(createColumnGeometry(0.03, 0.03, 0.02, 6), { at: [0, derrickMastHeight + 0.02, 0] }), palette.brass, 'metal');
  const boomTip: Vec3 = [0, 0.42, 0.3];
  derrick.add(createRodGeometry([0, 0.08, 0.02], boomTip, 0.016, 5), palette.timberLight);
  derrick.add(createRodGeometry([0, derrickMastHeight, 0], boomTip, 0.003, 3), palette.ironDark);
  derrick.add(placed(createColumnGeometry(0.022, 0.025, 0.022, 8), { at: [0, 0.065, 0.02] }), palette.brass, 'metal');
  const blockTop = 0.16;
  derrick.add(createRodGeometry(boomTip, [0, blockTop + 0.02, boomTip[2]], 0.003, 3), palette.ironDark);
  derrick.add(placed(createBevelledBoxGeometry({ width: 0.08, height: 0.06, depth: 0.08 }, 0.008), { at: [0, blockTop - 0.06, boomTip[2]] }), palette.cream);
  derrick.add(placed(createBevelledBoxGeometry({ width: 0.05, height: 0.012, depth: 0.012 }, 0.003), { at: [0, blockTop, boomTip[2]] }), palette.iron);
  const group = derrick.buildSingleMeshGroup('derrick', 'matte');
  group.position.set(...derrickFoot);
  group.rotation.y = 0.5;
  return group;
}

function createWinchGear(): Group {
  const gear = new ModelAssembly();
  gear.add(createGearGeometry({ radius: 0.065, toothCount: 12, thickness: 0.018, holeCount: 4 }), palette.brass, 'metal');
  const group = gear.buildGroup('winch gear');
  group.rotation.y = Math.PI / 2;
  group.position.set(winchGearCentre[0] + 0.04, winchGearCentre[1], winchGearCentre[2]);
  return group;
}
