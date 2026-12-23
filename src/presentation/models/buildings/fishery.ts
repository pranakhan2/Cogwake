// The fishery: a weatherboarded net loft on a stone quay with a copper-roofed
// smokehouse beside it, silver fish drying on a rack, and a timber jetty
// towards +z (the model's front, turned to the sea). At the jetty's end a
// brass-geared derrick lowers a net into the water and winches it up full.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { HaulingNet } from '../animation/HaulingNet';
import { SmokePlume } from '../animation/SmokePlume';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBallGeometry, createColumnGeometry, createDiscGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addBarrel, addCrate } from '../parts/cargo';
import { addSmokestack } from '../parts/chimney';
import { addDoor } from '../parts/door';
import { createFishGeometry } from '../parts/fish';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';

const quayHeight = 0.07;
const quayBackZ = -0.45;
const quayFrontZ = -0.02;
const loftCentre: Vec3 = [-0.18, quayHeight, -0.25];
const loftWidth = 0.4;
const loftDepth = 0.3;
const loftWallHeight = 0.24;
const smokehouseCentre: Vec3 = [0.24, quayHeight, -0.3];
const jettyCentreX = 0.16;
const jettyWidth = 0.24;
/** The jetty runs past the tile's edge: the beach slopes on for half a tile before there is water to fish. */
const jettyEndZ = 0.72;
const jettyDeckHeight = 0.06;
const derrickFoot: Vec3 = [jettyCentreX, jettyDeckHeight, 0.66];
const derrickHead: Vec3 = [jettyCentreX, 0.5, 0.96];
const winchCentre: Vec3 = [jettyCentreX, jettyDeckHeight + 0.07, 0.46];
const netRadius = 0.085;
const secondsPerHaul = 9;

export function createFisheryModel(): GameModel {
  const fishery = new ModelAssembly({ groundShadeHeight: 0.1, seed: 37 });
  addQuay(fishery);
  addNetLoft(fishery);
  const flueTop = addSmokehouse(fishery);
  addJetty(fishery);
  addDerrick(fishery);
  addDryingRack(fishery, [-0.22, 0, 0.1]);
  addCrate(fishery, [0.04, quayHeight, -0.07], 0.07, 0.3);
  addBarrel(fishery, [0.41, quayHeight, -0.1], 0.09);

  const net = createNet();
  const winch = createWinch();
  const smoke = new SmokePlume({
    vents: [flueTop],
    puffRadius: 0.032,
    riseHeight: 0.35,
    lifetimeSeconds: 3,
    colour: palette.smokeLight,
    fadeColour: palette.steamWhite,
    puffsPerVent: 6,
  });

  const object = new Group();
  object.name = 'fishery';
  object.add(fishery.buildGroup('fishery quay'), net, winch, smoke.mesh);
  const hauling = new HaulingNet({ net, winch, loweredHeight: 0.04, raisedHeight: derrickHead[1] - 0.05, secondsPerHaul });
  return createGameModel({ object, animators: [hauling, smoke], spinUpRate: 0.9 });
}

function addQuay(fishery: ModelAssembly): void {
  const depth = quayFrontZ - quayBackZ;
  fishery.add(placed(createBevelledBoxGeometry({ width: 0.9, height: quayHeight + 0.2, depth }, 0.015), { at: [0, -0.2, (quayBackZ + quayFrontZ) / 2] }), palette.stoneLight);
  fishery.add(placed(createBevelledBoxGeometry({ width: 0.9, height: 0.025, depth: 0.04 }, 0.008), { at: [0, quayHeight - 0.005, quayFrontZ - 0.02] }), palette.stoneDark);
}

function addNetLoft(fishery: ModelAssembly): void {
  const [x, y, z] = loftCentre;
  fishery.add(placed(createBevelledBoxGeometry({ width: loftWidth, height: loftWallHeight, depth: loftDepth }, 0.012), { at: [x, y, z] }), palette.clothBlue);
  // Weatherboards: a cream batten at each course, all the way round.
  for (const share of [0.25, 0.5, 0.75]) {
    fishery.add(placed(createBevelledBoxGeometry({ width: loftWidth + 0.012, height: 0.008, depth: loftDepth + 0.012 }, 0.002), { at: [x, y + loftWallHeight * share, z] }), palette.cream);
  }
  addGableRoof(fishery, {
    centreX: x,
    centreZ: z,
    eavesHeight: y + loftWallHeight,
    length: loftWidth,
    span: loftDepth,
    rise: 0.16,
    overhang: 0.04,
    roofColour: palette.patinaTeal,
    gableColour: palette.clothBlue,
  });
  const frontZ = z + loftDepth / 2 + 0.006;
  addDoor(fishery, { at: [x - 0.09, y, frontZ], facing: 'front', width: 0.09, height: 0.16, colour: palette.timberDark });
  addGaslitWindow(fishery, { at: [x + 0.08, y + 0.13, frontZ], facing: 'front', width: 0.08, height: 0.07, frameColour: palette.cream });
  // A brass fish on the roof ridge, for a weathervane.
  const ridgeTop = y + loftWallHeight + 0.16;
  fishery.add(createRodGeometry([x, ridgeTop, z], [x, ridgeTop + 0.1, z], 0.005, 4), palette.ironDark);
  fishery.add(placed(createFishGeometry(0.12), { at: [x, ridgeTop + 0.11, z], turn: [0, 0.9, 0] }), palette.brass, 'metal');
}

/** Returns the top of its flue. */
function addSmokehouse(fishery: ModelAssembly): Vec3 {
  const [x, y, z] = smokehouseCentre;
  const size = 0.18;
  const wallHeight = 0.2;
  fishery.add(placed(createBevelledBoxGeometry({ width: size, height: wallHeight, depth: size }, 0.01), { at: [x, y, z] }), palette.brick);
  fishery.add(placed(createColumnGeometry(size * 0.72, 0.09, size * 0.3, 4), { at: [x, y + wallHeight, z], turn: [0, Math.PI / 4, 0] }), palette.copper, 'metal');
  addDoor(fishery, { at: [x, y, z + size / 2 + 0.004], facing: 'front', width: 0.07, height: 0.13, colour: palette.timberDark });
  return addSmokestack(fishery, { at: [x, y + wallHeight + 0.07, z], height: 0.16, width: 0.035, colour: palette.ironDark });
}

function addJetty(fishery: ModelAssembly): void {
  const length = jettyEndZ - quayFrontZ;
  const plankCount = 13;
  for (let plank = 0; plank < plankCount; plank += 1) {
    const z = quayFrontZ + (length * (plank + 0.5)) / plankCount;
    const board = createBevelledBoxGeometry({ width: jettyWidth, height: 0.02, depth: length / plankCount - 0.006 }, 0.004);
    fishery.add(placed(board, { at: [jettyCentreX, jettyDeckHeight - 0.02, z] }), plank % 3 === 0 ? palette.timberLight : palette.timber);
  }
  for (const side of [-1, 1]) {
    for (const z of [0.1, 0.4, jettyEndZ - 0.02]) {
      fishery.add(placed(createColumnGeometry(0.018, 0.26, 0.018, 6), { at: [jettyCentreX + side * (jettyWidth / 2 - 0.015), -0.2, z] }), palette.timberDark);
    }
  }
}

/** An iron A-frame leaning out over the water, with a rope run back to the winch. */
function addDerrick(fishery: ModelAssembly): void {
  const [footX, footY, footZ] = derrickFoot;
  for (const side of [-1, 1]) {
    fishery.add(createRodGeometry([footX + side * 0.09, footY, footZ], derrickHead, 0.011, 5), palette.iron);
    fishery.add(createRodGeometry([footX + side * 0.05, footY, winchCentre[2] - 0.05], [footX + side * 0.05, winchCentre[1], winchCentre[2]], 0.01, 4), palette.ironDark);
  }
  const halfway: Vec3 = [footX, (footY + derrickHead[1]) / 2, (footZ + derrickHead[2]) / 2];
  fishery.add(createRodGeometry([footX - 0.05, halfway[1], halfway[2]], [footX + 0.05, halfway[1], halfway[2]], 0.007, 4), palette.brass, 'metal');
  fishery.add(placed(createDiscGeometry(0.03, 0.02, 10), { at: derrickHead, turn: [0, Math.PI / 2, 0] }), palette.brass, 'metal');
  fishery.add(createRodGeometry(derrickHead, winchCentre, 0.004, 4), palette.hay);
}

function addDryingRack(fishery: ModelAssembly, at: Vec3): void {
  const [x, y, z] = at;
  const halfWidth = 0.15;
  const railHeight = 0.17;
  for (const side of [-1, 1]) {
    fishery.add(createRodGeometry([x + side * halfWidth, y - 0.05, z - 0.03], [x + side * halfWidth, y + railHeight, z], 0.009, 4), palette.timberDark);
    fishery.add(createRodGeometry([x + side * halfWidth, y - 0.05, z + 0.03], [x + side * halfWidth, y + railHeight, z], 0.009, 4), palette.timberDark);
  }
  fishery.add(createRodGeometry([x - halfWidth - 0.02, y + railHeight, z], [x + halfWidth + 0.02, y + railHeight, z], 0.008, 4), palette.timber);
  const fishCount = 5;
  for (let fish = 0; fish < fishCount; fish += 1) {
    const alongRail = x - halfWidth + (2 * halfWidth * (fish + 0.5)) / fishCount;
    fishery.add(placed(createFishGeometry(0.09), { at: [alongRail, y + railHeight - 0.055, z], turn: [Math.PI / 2, 0, 0] }), palette.fishSilver, 'metal');
  }
}

/** A bag of netting full of fish, hanging from its origin. */
function createNet(): Group {
  const bag = new ModelAssembly({ seed: 41 });
  const bagCentreY = -0.16;
  bag.add(createRodGeometry([0, 0, 0], [0, bagCentreY + netRadius, 0], 0.004, 4), palette.hay);
  for (let meridian = 0; meridian < 4; meridian += 1) {
    bag.add(placed(createRingGeometry(netRadius, 0.004, 12), { at: [0, bagCentreY, 0], turn: [0, (meridian * Math.PI) / 4, 0] }), palette.hay);
  }
  for (const level of [-0.45, 0, 0.45]) {
    const radius = netRadius * Math.sqrt(1 - level * level);
    bag.add(placed(createRingGeometry(radius, 0.004, 12), { at: [0, bagCentreY + level * netRadius, 0], turn: [Math.PI / 2, 0, 0] }), palette.hay);
  }
  bag.add(placed(createBallGeometry(netRadius * 0.6, 1), { at: [0, bagCentreY - 0.015, 0] }), palette.fishSilver);
  for (let fish = 0; fish < 6; fish += 1) {
    const angle = (fish / 6) * Math.PI * 2;
    bag.add(placed(createFishGeometry(0.08), { at: [Math.cos(angle) * 0.045, bagCentreY + 0.012 * (fish % 3), Math.sin(angle) * 0.045], turn: [0.5, angle * 2.3, 0] }), palette.fishSilver);
  }
  const net = bag.buildSingleMeshGroup('net', 'matte');
  net.position.set(derrickHead[0], derrickHead[1], derrickHead[2]);
  return net;
}

function createWinch(): Group {
  const drum = new ModelAssembly({ seed: 43 });
  const acrossJetty: Vec3 = [0, Math.PI / 2, 0];
  drum.add(placed(createDiscGeometry(0.03, 0.09, 10), { at: [0, 0, 0], turn: acrossJetty }), palette.timber);
  drum.add(placed(createGearGeometry({ radius: 0.055, toothCount: 12, thickness: 0.014, toothDepth: 0.16 }), { at: [0.058, 0, 0], turn: acrossJetty }), palette.brass);
  const winch = drum.buildSingleMeshGroup('winch', 'metal');
  winch.position.set(...winchCentre);
  return winch;
}
