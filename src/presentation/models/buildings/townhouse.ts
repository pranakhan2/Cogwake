// The townhouse: a tall, narrow brick house of three floors on a cottage's
// plot, with stone bands between the floors, arched gaslit windows, a brass
// lamp by the blue front door, a chimney at each end and a whirling cog on
// a mast. Its front garden is the cottage's, so a rebuilt home looks at home.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBallGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addBrickChimney } from '../parts/chimney';
import { addDoor } from '../parts/door';
import { addFoundation } from '../parts/foundation';
import { addGableRoof } from '../parts/gableRoof';
import { addPicketFence, addShrub } from '../parts/garden';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';

const plinthHeight = 0.06;
const wallWidth = 0.58;
const wallDepth = 0.42;
const floorHeight = 0.21;
const floorCount = 3;
const wallHeight = floorHeight * floorCount;
const eavesHeight = plinthHeight + wallHeight;
const roofRise = 0.17;
const wallsCentreZ = -0.08;
const frontWallZ = wallsCentreZ + wallDepth / 2;
const windowColumns = [-0.17, 0.02, 0.18] as const;
const doorX = windowColumns[0];
const windowSize = { width: 0.075, height: 0.1 };

export function createTownhouseModel(): GameModel {
  const house = new ModelAssembly({ groundShadeHeight: 0.14, seed: 91 });
  addFoundation(house, { width: wallWidth + 0.06, depth: wallDepth + 0.06, height: plinthHeight, centreZ: wallsCentreZ });
  addWalls(house);
  addWindows(house);
  addDoorAndLamp(house);
  addGableRoof(house, { centreX: 0, centreZ: wallsCentreZ, eavesHeight, length: wallWidth, span: wallDepth, rise: roofRise, overhang: 0.035, roofColour: palette.roofSlate, gableColour: palette.brick });
  const chimneyTops = [-1, 1].map((side) => addBrickChimney(house, { at: [side * (wallWidth / 2 - 0.06), eavesHeight + 0.04, wallsCentreZ - 0.05], height: 0.24, width: 0.08 }));
  addFrontGarden(house);
  const weatherCog = createWeatherCog(house);
  const smoke = new SmokePlume({ vents: chimneyTops, puffRadius: 0.045, riseHeight: 0.45, lifetimeSeconds: 3.4, colour: palette.smokeLight, fadeColour: palette.steamWhite, puffsPerVent: 6 });

  const object = new Group();
  object.name = 'townhouse';
  object.add(house.buildGroup('townhouse body'), weatherCog, smoke.mesh);
  return createGameModel({ object, animators: [new SpinningPart(weatherCog, 'z', 2.4, 0.15), smoke] });
}

/** Brick, with a pale stone band at every floor and stone at the corners. */
function addWalls(house: ModelAssembly): void {
  house.add(placed(createBevelledBoxGeometry({ width: wallWidth, height: wallHeight, depth: wallDepth }, 0.01), { at: [0, plinthHeight, wallsCentreZ] }), palette.brick);
  for (let floor = 1; floor <= floorCount; floor += 1) {
    const isEaves = floor === floorCount;
    const band = createBevelledBoxGeometry({ width: wallWidth + (isEaves ? 0.05 : 0.025), height: isEaves ? 0.03 : 0.018, depth: wallDepth + (isEaves ? 0.05 : 0.025) }, 0.004);
    house.add(placed(band, { at: [0, plinthHeight + floor * floorHeight - 0.015, wallsCentreZ] }), palette.cream);
  }
  for (const sideX of [-1, 1]) {
    const cornerStone = createBevelledBoxGeometry({ width: 0.035, height: wallHeight, depth: 0.035 }, 0.005);
    house.add(placed(cornerStone, { at: [sideX * (wallWidth / 2 - 0.012), plinthHeight, frontWallZ - 0.012] }), palette.stoneLight);
  }
}

function addWindows(house: ModelAssembly): void {
  for (let floor = 0; floor < floorCount; floor += 1) {
    const up = plinthHeight + floor * floorHeight + 0.1;
    for (const x of windowColumns) {
      const isDoorway = floor === 0 && x === doorX;
      if (!isDoorway) {
        addGaslitWindow(house, { at: [x, up, frontWallZ], facing: 'front', ...windowSize, frameColour: palette.cream, hasArchedHead: floor === 0 });
      }
    }
    for (const facing of ['left', 'right'] as const) {
      addGaslitWindow(house, { at: [(facing === 'left' ? -1 : 1) * (wallWidth / 2), up, wallsCentreZ + 0.02], facing, ...windowSize, frameColour: palette.cream });
    }
  }
}

function addDoorAndLamp(house: ModelAssembly): void {
  addDoor(house, { at: [doorX, plinthHeight, frontWallZ], facing: 'front', width: 0.085, height: 0.15, colour: palette.clothBlue });
  const step = createBevelledBoxGeometry({ width: 0.14, height: plinthHeight * 0.55, depth: 0.08 }, 0.006);
  house.add(placed(step, { at: [doorX, 0, frontWallZ + 0.06] }), palette.stoneLight);
  const lampX = doorX + 0.085;
  const lampY = plinthHeight + 0.15;
  house.add(createRodGeometry([lampX, lampY, frontWallZ], [lampX, lampY, frontWallZ + 0.035], 0.006, 5), palette.brass, 'metal');
  house.add(placed(createBallGeometry(0.016, 1), { at: [lampX, lampY - 0.012, frontWallZ + 0.04] }), palette.gaslight, 'gaslight');
}

function addFrontGarden(house: ModelAssembly): void {
  house.add(placed(createBevelledBoxGeometry({ width: 0.1, height: 0.012, depth: 0.16 }, 0.004), { at: [doorX, 0, 0.27] }), palette.stoneLight);
  addPicketFence(house, { from: [-0.42, 0, 0.36], to: [-0.25, 0, 0.36] });
  addPicketFence(house, { from: [-0.1, 0, 0.36], to: [0.4, 0, 0.36] });
  addShrub(house, [0.3, 0, 0.26], 0.065, 92);
  addShrub(house, [0.05, 0, 0.27], 0.05, 93);
}

/** The cog on its mast above the ridge; the mast goes with the house, the cog turns. */
function createWeatherCog(house: ModelAssembly): Group {
  const mastFoot = eavesHeight + roofRise + 0.01;
  const cogHeight = mastFoot + 0.12;
  house.add(createRodGeometry([0, mastFoot, wallsCentreZ], [0, cogHeight, wallsCentreZ], 0.007, 5), palette.ironDark);
  const cogParts = new ModelAssembly();
  cogParts.add(createGearGeometry({ radius: 0.05, toothCount: 8, thickness: 0.014, holeCount: 4 }), palette.brassLight, 'metal');
  const cog = cogParts.buildGroup('weather cog');
  cog.position.set(0, cogHeight, wallsCentreZ);
  return cog;
}
