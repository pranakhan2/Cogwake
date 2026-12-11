// The farm: a red barn under a patina-green roof, a tall iron windpump whose
// brass rotor turns in the breeze (faster while the farm works), a field of
// ripening wheat in front and round hay bales.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createDiscGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { addCropRows } from '../parts/cropRows';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { addPicketFence } from '../parts/garden';
import { addSack } from '../parts/cargo';
import { addFoundation } from '../parts/foundation';

const barnWidth = 0.42;
const barnDepth = 0.36;
const barnCentre: Vec3 = [-0.17, 0, -0.22];
const barnWallHeight = 0.28;
const plinthHeight = 0.03;
const windpumpFoot: Vec3 = [0.28, 0, -0.25];
const windpumpHeight = 0.72;
const rotorCentre: Vec3 = [windpumpFoot[0], windpumpHeight + 0.03, windpumpFoot[2] + 0.06];

export function createFarmModel(): GameModel {
  const farm = new ModelAssembly({ groundShadeHeight: 0.08, seed: 23 });
  addBarn(farm);
  addWindpumpTower(farm);
  addCropRows(farm, { at: [0.02, 0, 0.24], rowLength: 0.74, depth: 0.36, rowCount: 4, tuftsPerRow: 9, seed: 5 });
  addHayBale(farm, [0.12, 0, -0.04], 0.3);
  addHayBale(farm, [0.24, 0, 0.0], -0.2);
  addSack(farm, [-0.38, 0, 0.02], 0.06, 0.3);
  addPicketFence(farm, { from: [-0.42, 0, 0.43], to: [0.42, 0, 0.43], height: 0.05 });

  const rotor = createWindpumpRotor();
  const object = new Group();
  object.name = 'farm';
  object.add(farm.buildGroup('farm body'), rotor);
  return createGameModel({ object, animators: [new SpinningPart(rotor, 'z', -4.5, 0.2)] });
}

function addBarn(farm: ModelAssembly): void {
  const [x, , z] = barnCentre;
  addFoundation(farm, { width: barnWidth + 0.03, depth: barnDepth + 0.03, height: plinthHeight, centreX: x, centreZ: z });
  farm.add(placed(createBevelledBoxGeometry({ width: barnWidth, height: barnWallHeight, depth: barnDepth }, 0.012), { at: [x, plinthHeight, z] }), palette.brick);
  // Cream corner boards, as barns are trimmed.
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      farm.add(placed(createBevelledBoxGeometry({ width: 0.022, height: barnWallHeight, depth: 0.022 }, 0.004), { at: [x + sideX * (barnWidth / 2 - 0.006), plinthHeight, z + sideZ * (barnDepth / 2 - 0.006)] }), palette.cream);
    }
  }
  const eavesHeight = plinthHeight + barnWallHeight;
  addGableRoof(farm, {
    centreX: x,
    centreZ: z,
    eavesHeight,
    length: barnDepth,
    span: barnWidth,
    rise: 0.2,
    overhang: 0.04,
    roofColour: palette.patinaTeal,
    gableColour: palette.brick,
    ridgeRunsFrontToBack: true,
  });
  addBarnDoors(farm, [x, plinthHeight, z + barnDepth / 2]);
  addGaslitWindow(farm, { at: [x, eavesHeight + 0.07, z + barnDepth / 2], facing: 'front', width: 0.07, height: 0.06, frameColour: palette.cream });
  addGaslitWindow(farm, { at: [x + barnWidth / 2, plinthHeight + 0.17, z], facing: 'right', width: 0.07, height: 0.07, frameColour: palette.cream });
}

/** Big double doors with the cream cross-bracing every barn door has. */
function addBarnDoors(farm: ModelAssembly, threshold: Vec3): void {
  const [x, y, z] = threshold;
  const doorWidth = 0.18;
  const doorHeight = 0.2;
  farm.add(placed(createBevelledBoxGeometry({ width: doorWidth, height: doorHeight, depth: 0.016 }, 0.004), { at: [x, y, z + 0.004] }), palette.roofRed);
  farm.add(placed(createBevelledBoxGeometry({ width: doorWidth + 0.02, height: 0.016, depth: 0.02 }, 0.004), { at: [x, y + doorHeight, z + 0.006] }), palette.cream);
  for (const side of [-1, 1]) {
    const leafCentreX = x + side * doorWidth / 4;
    farm.add(placed(createBevelledBoxGeometry({ width: 0.014, height: doorHeight, depth: 0.02 }, 0.003), { at: [x + side * doorWidth / 2, y, z + 0.006] }), palette.cream);
    for (const slant of [-1, 1]) {
      const brace = createBevelledBoxGeometry({ width: 0.012, height: Math.hypot(doorWidth / 2, doorHeight) * 0.92, depth: 0.012 }, 0.003);
      brace.translate(0, -Math.hypot(doorWidth / 2, doorHeight) * 0.46, 0);
      farm.add(placed(brace, { at: [leafCentreX, y + doorHeight / 2, z + 0.014], turn: [0, 0, slant * Math.atan2(doorWidth / 2, doorHeight)] }), palette.cream);
    }
  }
}

function addWindpumpTower(farm: ModelAssembly): void {
  const [x, , z] = windpumpFoot;
  const footSpread = 0.09;
  const topSpread = 0.025;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (const [sideX, sideZ] of corners) {
    farm.add(createRodGeometry([x + sideX * footSpread, 0, z + sideZ * footSpread], [x + sideX * topSpread, windpumpHeight, z + sideZ * topSpread], 0.008, 4), palette.iron);
    farm.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.02, depth: 0.03 }, 0.004), { at: [x + sideX * footSpread, 0, z + sideZ * footSpread] }), palette.stoneLight);
  }
  // Cross braces between the legs at three heights.
  for (const share of [0.25, 0.5, 0.75]) {
    const spread = footSpread + (topSpread - footSpread) * share;
    const height = windpumpHeight * share;
    for (let corner = 0; corner < corners.length; corner += 1) {
      const [fromX, fromZ] = corners[corner] ?? [0, 0];
      const [toX, toZ] = corners[(corner + 1) % corners.length] ?? [0, 0];
      farm.add(createRodGeometry([x + fromX * spread, height, z + fromZ * spread], [x + toX * spread, height, z + toZ * spread], 0.004, 4), palette.brass, 'metal');
    }
  }
  // Gearbox on top, with a tail vane to keep the rotor into the wind.
  farm.add(placed(createBevelledBoxGeometry({ width: 0.05, height: 0.05, depth: 0.09 }, 0.01), { at: [x, windpumpHeight, z] }), palette.copper, 'metal');
  farm.add(createRodGeometry([x, windpumpHeight + 0.03, z - 0.03], [x, windpumpHeight + 0.04, z - 0.2], 0.005, 4), palette.iron);
  const vane = createBevelledBoxGeometry({ width: 0.008, height: 0.08, depth: 0.1 }, 0.002);
  farm.add(placed(vane, { at: [x, windpumpHeight + 0.0, z - 0.21] }), palette.cream);
  farm.add(createRodGeometry([x, windpumpHeight + 0.03, z], [rotorCentre[0], rotorCentre[1], rotorCentre[2]], 0.006, 5), palette.brass, 'metal');
  // A water trough at the foot.
  farm.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.035, depth: 0.05 }, 0.006), { at: [x, 0, z + 0.14] }), palette.timberDark);
  farm.add(placed(createBevelledBoxGeometry({ width: 0.1, height: 0.004, depth: 0.034 }, 0.001), { at: [x, 0.033, z + 0.14] }), palette.seaLight);
}

function addHayBale(farm: ModelAssembly, at: Vec3, turnAboutY: number): void {
  const bale = createDiscGeometry(0.045, 0.07, 10);
  bale.rotateY(Math.PI / 2);
  farm.add(placed(bale, { at: [at[0], at[1] + 0.043, at[2]], turn: [0, turnAboutY, 0] }), palette.hay);
  const band = createDiscGeometry(0.047, 0.01, 10);
  band.rotateY(Math.PI / 2);
  farm.add(placed(band, { at: [at[0], at[1] + 0.043, at[2]], turn: [0, turnAboutY, 0] }), palette.timber);
}

const rotorBladeCount = 12;

function createWindpumpRotor(): Group {
  const rotor = new ModelAssembly({ seed: 29 });
  for (let blade = 0; blade < rotorBladeCount; blade += 1) {
    const angle = (blade / rotorBladeCount) * Math.PI * 2;
    const vane = createBevelledBoxGeometry({ width: 0.035, height: 0.11, depth: 0.004 }, 0.001);
    vane.translate(0, 0.045, 0);
    // Each blade is pitched a little, like a real windpump's sails.
    vane.rotateY(0.35);
    vane.rotateZ(angle);
    rotor.add(vane, blade % 2 === 0 ? palette.brassLight : palette.brass, 'metal');
  }
  rotor.add(createRingGeometry(0.155, 0.006, 18), palette.copper, 'metal');
  rotor.add(createDiscGeometry(0.03, 0.03, 8), palette.copperDark, 'metal');
  const group = rotor.buildGroup('windpump rotor');
  group.position.set(...rotorCentre);
  return group;
}
