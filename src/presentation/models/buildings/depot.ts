// The depot: the island's storehouse. A stone-and-timber warehouse under a
// ribbed copper barrel vault, with tall cargo doors, a hoist beam whose brass
// gear turns while goods move, a patina ventilator on the roof and crates
// stacked by the loading bay.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { addArchedRoof } from '../parts/archedRoof';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createDomeGeometry, createRodGeometry } from '../parts/basicSolids';
import { addBarrel, addCrate, addSack } from '../parts/cargo';
import { addDoor } from '../parts/door';
import { addFoundation } from '../parts/foundation';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';
import { addPorthole } from '../parts/porthole';
import { addGasLamp } from '../parts/gasLamp';

const plinthHeight = 0.05;
const hallWidth = 0.64;
const hallDepth = 0.6;
const hallCentreZ = -0.1;
const stoneCourseHeight = 0.14;
const wallHeight = 0.36;
const springHeight = plinthHeight + wallHeight;
const frontWallZ = hallCentreZ + hallDepth / 2;
const hoistGearCentre = [0.2, springHeight - 0.08, frontWallZ + 0.01] as const;

export function createDepotModel(): GameModel {
  const depot = new ModelAssembly({ groundShadeHeight: 0.14, seed: 7 });
  addFoundation(depot, { width: hallWidth + 0.06, depth: hallDepth + 0.06, height: plinthHeight, centreZ: hallCentreZ });
  addWarehouseWalls(depot);
  addArchedRoof(depot, {
    centreX: 0,
    centreZ: hallCentreZ,
    springHeight,
    span: hallWidth + 0.08,
    length: hallDepth + 0.08,
    roofColour: palette.copper,
    endWallColour: palette.timberLight,
    archHeightShare: 0.7,
    ribCount: 4,
  });
  addRoofVentilator(depot);

  addDoor(depot, { at: [-0.04, plinthHeight, frontWallZ], facing: 'front', width: 0.2, height: 0.27, colour: palette.timber });
  addPorthole(depot, { at: [0, springHeight + 0.15, frontWallZ + 0.01], facing: 'front', radius: 0.05, hasRivets: true });
  for (const sideZ of [-0.16, 0.08]) {
    addGaslitWindow(depot, { at: [hallWidth / 2, plinthHeight + 0.25, hallCentreZ + sideZ], facing: 'right', width: 0.07, height: 0.09, hasArchedHead: true });
    addGaslitWindow(depot, { at: [-hallWidth / 2, plinthHeight + 0.25, hallCentreZ + sideZ], facing: 'left', width: 0.07, height: 0.09, hasArchedHead: true });
  }
  addHoistBeam(depot);
  addLoadingBay(depot);
  addGasLamp(depot, [-0.38, 0, 0.36], 0.26);

  const hoistGear = createHoistGear();
  const object = new Group();
  object.name = 'depot';
  object.add(depot.buildGroup('depot body'), hoistGear);
  return createGameModel({ object, animators: [new SpinningPart(hoistGear, 'z', 1.8)] });
}

function addWarehouseWalls(depot: ModelAssembly): void {
  const stoneCourse = createBevelledBoxGeometry({ width: hallWidth, height: stoneCourseHeight, depth: hallDepth }, 0.012);
  depot.add(placed(stoneCourse, { at: [0, plinthHeight, hallCentreZ] }), palette.stoneDark);
  const timberWalls = createBevelledBoxGeometry({ width: hallWidth - 0.02, height: wallHeight - stoneCourseHeight, depth: hallDepth - 0.02 }, 0.01);
  depot.add(placed(timberWalls, { at: [0, plinthHeight + stoneCourseHeight, hallCentreZ] }), palette.timber);
  const pilasterCount = 4;
  for (let pilaster = 0; pilaster < pilasterCount; pilaster += 1) {
    const z = hallCentreZ - hallDepth / 2 + 0.02 + ((hallDepth - 0.04) * pilaster) / (pilasterCount - 1);
    for (const sideX of [-1, 1]) {
      const post = createBevelledBoxGeometry({ width: 0.03, height: wallHeight, depth: 0.04 }, 0.006);
      depot.add(placed(post, { at: [sideX * (hallWidth / 2 + 0.005), plinthHeight, z] }), palette.timberDark);
    }
  }
}

function addRoofVentilator(depot: ModelAssembly): void {
  const roofTop = springHeight + (hallWidth + 0.08) / 2 * 0.7;
  const z = hallCentreZ - 0.06;
  depot.add(placed(createColumnGeometry(0.07, 0.09, 0.07, 8), { at: [0, roofTop - 0.03, z] }), palette.patinaTeal, 'metal');
  depot.add(placed(createColumnGeometry(0.095, 0.02, 0.08, 8), { at: [0, roofTop + 0.06, z] }), palette.brass, 'metal');
  depot.add(placed(createDomeGeometry(0.08, 8, 2), { at: [0, roofTop + 0.08, z] }), palette.patinaTeal, 'metal');
  depot.add(placed(createColumnGeometry(0.012, 0.06, 0.002, 5), { at: [0, roofTop + 0.15, z] }), palette.brassLight, 'metal');
}

function addHoistBeam(depot: ModelAssembly): void {
  const beamHeight = springHeight + 0.03;
  const beamX = -0.04;
  const beam = createBevelledBoxGeometry({ width: 0.045, height: 0.045, depth: 0.18 }, 0.008);
  depot.add(placed(beam, { at: [beamX, beamHeight, frontWallZ + 0.07] }), palette.timberDark);
  depot.add(createRodGeometry([beamX, beamHeight, frontWallZ + 0.14], [beamX, plinthHeight + 0.24, frontWallZ + 0.14], 0.004, 4), palette.ironDark);
  depot.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.03, depth: 0.03 }, 0.005), { at: [beamX, beamHeight - 0.03, frontWallZ + 0.14] }), palette.brass, 'metal');
  addCrate(depot, [beamX, plinthHeight + 0.17, frontWallZ + 0.14], 0.07, 0.3);
  // The gear's axle housing on the wall.
  depot.add(placed(createColumnGeometry(0.02, 0.03, 0.02, 8), { at: [...hoistGearCentre], turn: [Math.PI / 2, 0, 0] }), palette.ironDark);
}

function addLoadingBay(depot: ModelAssembly): void {
  addCrate(depot, [0.23, 0, 0.3], 0.11, 0.2);
  addCrate(depot, [0.36, 0, 0.27], 0.09, -0.3, palette.timber);
  addCrate(depot, [0.28, 0.11, 0.3], 0.08, 0.6);
  addBarrel(depot, [0.39, 0, 0.12], 0.11);
  addBarrel(depot, [0.39, 0, 0.02], 0.11);
  addSack(depot, [-0.27, 0, 0.3], 0.07, 0.4);
  addSack(depot, [-0.2, 0, 0.34], 0.06, -0.2);
}

function createHoistGear(): Group {
  const gearParts = new ModelAssembly();
  gearParts.add(createGearGeometry({ radius: 0.07, toothCount: 10, thickness: 0.02, holeCount: 5 }), palette.brass, 'metal');
  const gear = gearParts.buildGroup('hoist gear');
  gear.position.set(hoistGearCentre[0], hoistGearCentre[1], hoistGearCentre[2] + 0.03);
  return gear;
}
