// The brassworks: a brick melting house under a vaulted roof of brass, with
// one banded copper stack and a great cog turning over its glowing door. In
// the yard a crucible hangs from a gallows and tips to and fro over the
// moulds; finished bars and cogs lie stacked beside it.

import { Group, MeshStandardMaterial } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed, type Vec3 } from '../assembly/placement';
import { GlowFlicker } from '../animation/GlowFlicker';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import { SwingingPart } from '../animation/SwingingPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { addArchedRoof } from '../parts/archedRoof';
import { createColumnGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addSmokestack } from '../parts/chimney';
import { addFoundation } from '../parts/foundation';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';
import { createRockMassGeometry } from '../parts/rockMass';

const plinthHeight = 0.04;
const houseCentre: Vec3 = [-0.14, 0, -0.16];
const houseWidth = 0.5;
const houseDepth = 0.44;
const wallHeight = 0.26;
const houseFrontZ = houseCentre[2] + houseDepth / 2;
const roofSpring = plinthHeight + wallHeight;

/** The crucible hangs by its trunnions between two posts. */
const cruciblePivot: Vec3 = [0.28, 0.27, 0.14];
const crucibleRadius = 0.075;
const crucibleHeight = 0.13;
const postReach = crucibleRadius + 0.045;
const crucibleSwingRadians = 0.5;
const secondsPerPour = 7;

export function createBrassworksModel(): GameModel {
  const works = new ModelAssembly({ groundShadeHeight: 0.12, seed: 411 });
  addHouse(works);
  addGallows(works);
  addMoulds(works);
  addFinishedBrass(works);
  addYardHeaps(works);
  const stackTop = addSmokestack(works, { at: [houseCentre[0] + houseWidth / 2 + 0.09, 0, -0.3], height: 0.95, width: 0.13, colour: palette.copper });

  const glowMaterial = new MeshStandardMaterial({ color: palette.gaslight, emissive: palette.furnaceOrange, roughness: 0.6, flatShading: true });
  const crucible = createCrucible(glowMaterial);
  const glows = createGlows(glowMaterial);
  const cog = createCog();
  const smoke = new SmokePlume({ vents: [stackTop], puffRadius: 0.055, riseHeight: 0.6, lifetimeSeconds: 3.4, colour: palette.smokeDark, fadeColour: palette.smokeLight, puffsPerVent: 8 });

  const object = new Group();
  object.name = 'brassworks';
  object.add(works.buildGroup('brassworks body'), crucible, glows, cog, smoke.mesh);
  return createGameModel({
    object,
    animators: [new GlowFlicker(glowMaterial, 0.35, 1.8), new SwingingPart(crucible, 'x', crucibleSwingRadians, secondsPerPour), new SpinningPart(cog, 'z', -0.9), smoke],
    ownedMaterials: [glowMaterial],
  });
}

function addHouse(works: ModelAssembly): void {
  const [x, , z] = houseCentre;
  addFoundation(works, { width: houseWidth + 0.05, depth: houseDepth + 0.05, height: plinthHeight, centreX: x, centreZ: z });
  works.add(placed(createBevelledBoxGeometry({ width: houseWidth, height: wallHeight, depth: houseDepth }, 0.012), { at: [x, plinthHeight, z] }), palette.brick);
  addArchedRoof(works, { centreX: x, centreZ: z, springHeight: roofSpring, span: houseWidth + 0.05, length: houseDepth + 0.05, roofColour: palette.brass, endWallColour: palette.brick, archHeightShare: 0.72 });
  for (const side of [-1, 1]) {
    works.add(placed(createBevelledBoxGeometry({ width: 0.04, height: wallHeight, depth: 0.04 }, 0.006), { at: [x + side * (houseWidth / 2 - 0.012), plinthHeight, houseFrontZ - 0.012] }), palette.stoneLight);
    addGaslitWindow(works, { at: [x + side * 0.165, plinthHeight + 0.14, houseFrontZ], facing: 'front', width: 0.07, height: 0.11, hasArchedHead: true, frameColour: palette.ironDark });
  }
  addGaslitWindow(works, { at: [x - houseWidth / 2, plinthHeight + 0.14, z], facing: 'left', width: 0.08, height: 0.11, hasArchedHead: true, frameColour: palette.ironDark });
}

/** Two posts and a beam, with a brass bearing where each trunnion turns. */
function addGallows(works: ModelAssembly): void {
  const [x, y, z] = cruciblePivot;
  const beamHeight = y + 0.17;
  for (const side of [-1, 1]) {
    const postX = x + side * postReach;
    works.add(createRodGeometry([postX, 0, z], [postX, beamHeight, z], 0.018, 4), palette.timberDark);
    works.add(createRodGeometry([postX, 0, z - 0.1], [postX, y * 0.8, z], 0.012, 4), palette.timber);
    works.add(placed(createColumnGeometry(0.028, 0.03, 0.028, 10), { at: [postX - 0.015, y, z], turn: [0, 0, -Math.PI / 2] }), palette.brassLight, 'metal');
  }
  works.add(createRodGeometry([x - postReach - 0.03, beamHeight, z], [x + postReach + 0.03, beamHeight, z], 0.02, 4), palette.timberDark);
}

/** Built about its trunnions, so that it tips about them. */
function createCrucible(glowMaterial: MeshStandardMaterial): Group {
  const shell = new ModelAssembly({ seed: 412 });
  const foot = -crucibleHeight * 0.55;
  shell.add(placed(createColumnGeometry(crucibleRadius * 0.7, crucibleHeight, crucibleRadius, 12), { at: [0, foot, 0] }), palette.iron);
  shell.add(placed(createRingGeometry(crucibleRadius, 0.012, 14), { at: [0, foot + crucibleHeight, 0], turn: [Math.PI / 2, 0, 0] }), palette.copper, 'metal');
  shell.add(createRodGeometry([-postReach, 0, 0], [postReach, 0, 0], 0.012, 6), palette.brass, 'metal');
  const melt = new ModelAssembly();
  melt.add(placed(createColumnGeometry(crucibleRadius * 0.88, 0.01, crucibleRadius * 0.88, 12), { at: [0, foot + crucibleHeight - 0.006, 0] }), palette.gaslight);
  const crucible = new Group();
  crucible.name = 'crucible';
  crucible.add(shell.buildGroup('crucible shell'), melt.buildSingleMesh('molten brass', glowMaterial));
  crucible.position.set(...cruciblePivot);
  return crucible;
}

/** The door, lit by the furnace behind it, and the metal in the two moulds poured last. */
function createGlows(glowMaterial: MeshStandardMaterial): Group {
  const parts = new ModelAssembly();
  parts.add(placed(createBevelledBoxGeometry({ width: 0.13, height: 0.18, depth: 0.012 }, 0.005), { at: [houseCentre[0], plinthHeight, houseFrontZ + 0.004] }), palette.furnaceOrange);
  for (const along of [-0.04, 0.04]) {
    parts.add(placed(createBevelledBoxGeometry({ width: 0.045, height: 0.006, depth: 0.11 }, 0.002), { at: [cruciblePivot[0] + along, 0.05, cruciblePivot[2] + 0.17] }), palette.gaslight);
  }
  const glows = new Group();
  glows.name = 'furnace light';
  glows.add(parts.buildSingleMesh('furnace light', glowMaterial));
  return glows;
}

/** An iron tray of long moulds, before the crucible. */
function addMoulds(works: ModelAssembly): void {
  const [x, , z] = cruciblePivot;
  works.add(placed(createBevelledBoxGeometry({ width: 0.18, height: 0.05, depth: 0.15 }, 0.006), { at: [x, 0, z + 0.17] }), palette.ironDark);
}

/** Bars in crossed layers, and two cogs leaning on them. */
function addFinishedBrass(works: ModelAssembly): void {
  const [x, z] = [-0.3, 0.27];
  const layerHeight = 0.028;
  for (let layer = 0; layer < 3; layer += 1) {
    const isCrosswise = layer % 2 === 1;
    for (const offset of [-0.055, 0, 0.055]) {
      const bar = createBevelledBoxGeometry({ width: isCrosswise ? 0.036 : 0.17, height: layerHeight - 0.003, depth: isCrosswise ? 0.17 : 0.036 }, 0.005);
      works.add(placed(bar, { at: [x + (isCrosswise ? offset : 0), layer * layerHeight, z + (isCrosswise ? 0 : offset)] }), palette.brassLight, 'metal');
    }
  }
  works.add(placed(createGearGeometry({ radius: 0.07, toothCount: 10, thickness: 0.02, holeCount: 4 }), { at: [x + 0.15, 0.062, z + 0.03], turn: [-0.35, 0, 0] }), palette.brass, 'metal');
  works.add(placed(createGearGeometry({ radius: 0.045, toothCount: 8, thickness: 0.018 }), { at: [x + 0.22, 0.04, z + 0.07], turn: [-0.4, 0.3, 0] }), palette.copper, 'metal');
}

function addYardHeaps(works: ModelAssembly): void {
  works.add(placed(createRockMassGeometry({ size: [0.07, 0.05, 0.06], seed: 413, flatBottom: true, pointCount: 16 }), { at: [0.38, 0, -0.12] }), palette.copperGreen);
  works.add(placed(createRockMassGeometry({ size: [0.055, 0.04, 0.05], seed: 414, flatBottom: true, pointCount: 14 }), { at: [0.27, 0, -0.08] }), palette.coalBlack);
}

/** Turns on the front of the vault, over the door: the works' own sign. */
function createCog(): Group {
  const parts = new ModelAssembly({ seed: 415 });
  parts.add(createGearGeometry({ radius: 0.095, toothCount: 12, thickness: 0.024, holeCount: 5 }), palette.brassLight, 'metal');
  const cog = parts.buildGroup('works cog');
  cog.position.set(houseCentre[0], roofSpring + 0.07, houseFrontZ + 0.045);
  return cog;
}
