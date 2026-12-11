// The cottage: a snug plaster-and-timber home under a steep copper-red roof,
// with gaslit windows, a smoking brick chimney and a little brass weather
// cog that whirls on the ridge.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createRodGeometry } from '../parts/basicSolids';
import { addBarrel } from '../parts/cargo';
import { addBrickChimney } from '../parts/chimney';
import { addDoor } from '../parts/door';
import { addFoundation } from '../parts/foundation';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';
import { addPorthole } from '../parts/porthole';
import { addShrub, addPicketFence } from '../parts/garden';

const plinthHeight = 0.05;
const wallWidth = 0.56;
const wallDepth = 0.42;
const wallHeight = 0.31;
const eavesHeight = plinthHeight + wallHeight;
const roofRise = 0.21;
const wallsCentreZ = -0.06;
const frontWallZ = wallsCentreZ + wallDepth / 2;

export function createCottageModel(): GameModel {
  const cottage = new ModelAssembly({ groundShadeHeight: 0.12, seed: 4 });
  addFoundation(cottage, { width: wallWidth + 0.06, depth: wallDepth + 0.06, height: plinthHeight, centreZ: wallsCentreZ });
  addPlasterWallsWithTimberFrame(cottage);
  addGableRoof(cottage, {
    centreX: 0,
    centreZ: wallsCentreZ,
    eavesHeight,
    length: wallWidth,
    span: wallDepth,
    rise: roofRise,
    overhang: 0.055,
    roofColour: palette.roofRed,
    gableColour: palette.cream,
  });
  const chimneyTop = addBrickChimney(cottage, { at: [0.17, eavesHeight, wallsCentreZ - 0.08], height: 0.3, width: 0.085 });

  addDoor(cottage, { at: [-0.1, plinthHeight, frontWallZ], facing: 'front', width: 0.085, height: 0.16 });
  addGaslitWindow(cottage, { at: [0.11, plinthHeight + 0.15, frontWallZ], facing: 'front', width: 0.1, height: 0.085 });
  addGaslitWindow(cottage, { at: [0, plinthHeight + 0.15, wallsCentreZ - wallDepth / 2], facing: 'back', width: 0.1, height: 0.085 });
  addGaslitWindow(cottage, { at: [-wallWidth / 2, plinthHeight + 0.15, wallsCentreZ], facing: 'left', width: 0.09, height: 0.085 });
  addPorthole(cottage, { at: [wallWidth / 2, eavesHeight + 0.08, wallsCentreZ], facing: 'right', radius: 0.035 });
  addGaslitWindow(cottage, { at: [wallWidth / 2, plinthHeight + 0.15, wallsCentreZ], facing: 'right', width: 0.09, height: 0.085 });

  addFrontGarden(cottage);
  addWeatherCogMast(cottage);

  const weatherCog = createWeatherCog();
  const smoke = new SmokePlume({
    vents: [chimneyTop],
    puffRadius: 0.05,
    riseHeight: 0.5,
    lifetimeSeconds: 3.4,
    colour: palette.smokeLight,
    fadeColour: palette.steamWhite,
    puffsPerVent: 9,
  });

  const object = new Group();
  object.name = 'cottage';
  object.add(cottage.buildGroup('cottage body'), weatherCog.object, smoke.mesh);
  return createGameModel({ object, animators: [weatherCog.spin, smoke] });
}

function addPlasterWallsWithTimberFrame(cottage: ModelAssembly): void {
  const walls = createBevelledBoxGeometry({ width: wallWidth, height: wallHeight, depth: wallDepth }, 0.012);
  cottage.add(placed(walls, { at: [0, plinthHeight, wallsCentreZ] }), palette.cream);
  const post = 0.024;
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      const cornerPost = createBevelledBoxGeometry({ width: post, height: wallHeight, depth: post }, 0.004);
      cottage.add(placed(cornerPost, { at: [sideX * (wallWidth / 2 - post / 3), plinthHeight, wallsCentreZ + sideZ * (wallDepth / 2 - post / 3)] }), palette.timberDark);
    }
  }
  const beltBeam = createBevelledBoxGeometry({ width: wallWidth + 0.012, height: 0.018, depth: wallDepth + 0.012 }, 0.004);
  cottage.add(placed(beltBeam, { at: [0, plinthHeight + wallHeight * 0.5, wallsCentreZ] }), palette.timberDark);
  const wallPlate = createBevelledBoxGeometry({ width: wallWidth + 0.016, height: 0.02, depth: wallDepth + 0.016 }, 0.004);
  cottage.add(placed(wallPlate, { at: [0, eavesHeight - 0.02, wallsCentreZ] }), palette.timberDark);
}

function addFrontGarden(cottage: ModelAssembly): void {
  const path = createBevelledBoxGeometry({ width: 0.1, height: 0.012, depth: 0.2 }, 0.004);
  cottage.add(placed(path, { at: [-0.1, 0, frontWallZ + 0.1] }), palette.stoneLight);
  addPicketFence(cottage, { from: [-0.42, 0, 0.36], to: [-0.17, 0, 0.36] });
  addPicketFence(cottage, { from: [-0.03, 0, 0.36], to: [0.4, 0, 0.36] });
  addShrub(cottage, [0.3, 0, 0.26], 0.07, 11);
  addShrub(cottage, [0.2, 0, 0.27], 0.05, 12);
  addShrub(cottage, [-0.33, 0, 0.25], 0.06, 13);
  addBarrel(cottage, [-0.37, 0, 0.12], 0.1);
}

const weatherCogHeight = eavesHeight + roofRise + 0.13;
const weatherCogX = -0.2;

function addWeatherCogMast(cottage: ModelAssembly): void {
  const mastFoot = eavesHeight + roofRise + 0.02;
  cottage.add(createRodGeometry([weatherCogX, mastFoot, wallsCentreZ], [weatherCogX, weatherCogHeight, wallsCentreZ], 0.007, 5), palette.ironDark, 'metal');
  cottage.add(placed(createColumnGeometry(0.016, 0.02, 0.01, 6), { at: [weatherCogX, mastFoot, wallsCentreZ] }), palette.brass, 'metal');
}

function createWeatherCog(): { object: Group; spin: SpinningPart } {
  const cogParts = new ModelAssembly();
  cogParts.add(createGearGeometry({ radius: 0.055, toothCount: 8, thickness: 0.014, holeCount: 4 }), palette.brassLight, 'metal');
  const object = cogParts.buildGroup('weather cog');
  object.position.set(weatherCogX, weatherCogHeight, wallsCentreZ);
  return { object, spin: new SpinningPart(object, 'z', 2.4, 0.15) };
}
