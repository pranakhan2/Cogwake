// The steelworks: a long brick hall under a steel-blue roof with twin banded
// stacks, and before it the converter, a great iron pear on trunnions that
// tips to and fro as it is blown, its mouth glowing and spitting sparks.
// Finished beams lie stacked by the door, coal waits on the other side.

import { Group, MeshStandardMaterial } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { GlowFlicker } from '../animation/GlowFlicker';
import { SmokePlume } from '../animation/SmokePlume';
import { SwingingPart } from '../animation/SwingingPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createColumnGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addSmokestack } from '../parts/chimney';
import { addFoundation } from '../parts/foundation';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { addPipe } from '../parts/pipe';
import { createRockMassGeometry } from '../parts/rockMass';

const plinthHeight = 0.04;
const hallCentre: Vec3 = [0, 0, -0.2];
const hallWidth = 0.82;
const hallDepth = 0.34;
const hallWallHeight = 0.27;
const hallFrontZ = hallCentre[2] + hallDepth / 2;
const stackFeet: readonly Vec3[] = [
  [-0.31, 0, -0.27],
  [-0.14, 0, -0.27],
];
const stackHeights = [1.2, 1.02] as const;

/** The converter turns about its trunnions, which rest on two iron frames. */
const trunnionCentre: Vec3 = [0.13, 0.3, 0.19];
const converterRadius = 0.13;
const converterBellyHeight = 0.13;
const converterNeckHeight = 0.12;
const converterMouthRadius = 0.07;
const frameOffsetX = converterRadius + 0.055;
/** Leaning towards the yard, it shows its glowing mouth; blowing, it tips either way of this. */
const converterLeanRadians = 0.42;
const converterSwingRadians = 0.3;
const secondsPerTip = 6;

export function createSteelworksModel(): GameModel {
  const works = new ModelAssembly({ groundShadeHeight: 0.12, seed: 71 });
  addHall(works);
  const stackTops = stackFeet.map((at, index) => addSmokestack(works, { at, height: stackHeights[index] ?? stackHeights[0], width: 0.1, colour: palette.roofSlate }));
  addConverterFrames(works);
  addAirPipe(works);
  addBeamStack(works, [-0.3, 0, 0.26]);
  addCoalHeap(works);

  const glowMaterial = new MeshStandardMaterial({ color: palette.furnaceOrange, emissive: palette.furnaceOrange, roughness: 0.6, flatShading: true });
  const converter = createConverter(glowMaterial);
  const doorway = createGlowingDoorway(glowMaterial);
  const smoke = new SmokePlume({ vents: stackTops, puffRadius: 0.06, riseHeight: 0.7, lifetimeSeconds: 3.5, colour: palette.smokeDark, fadeColour: palette.stoneLight, puffsPerVent: 8 });
  const sparks = new SmokePlume({ vents: [mouthAtRest()], puffRadius: 0.022, riseHeight: 0.42, lifetimeSeconds: 0.9, colour: palette.furnaceOrange, fadeColour: palette.gaslight, puffsPerVent: 9 });

  const object = new Group();
  object.name = 'steelworks';
  object.add(works.buildGroup('steelworks body'), converter, doorway, smoke.mesh, sparks.mesh);
  return createGameModel({
    object,
    animators: [new GlowFlicker(glowMaterial, 0.4, 2.2), new SwingingPart(converter, 'x', converterSwingRadians, secondsPerTip), smoke, sparks],
    ownedMaterials: [glowMaterial],
  });
}

function addHall(works: ModelAssembly): void {
  const [x, , z] = hallCentre;
  addFoundation(works, { width: hallWidth + 0.04, depth: hallDepth + 0.04, height: plinthHeight, centreX: x, centreZ: z });
  works.add(placed(createBevelledBoxGeometry({ width: hallWidth, height: hallWallHeight, depth: hallDepth }, 0.012), { at: [x, plinthHeight, z] }), palette.brick);
  const pierCount = 5;
  for (let pier = 0; pier < pierCount; pier += 1) {
    const along = x + (pier / (pierCount - 1) - 0.5) * (hallWidth - 0.03);
    works.add(placed(createBevelledBoxGeometry({ width: 0.03, height: hallWallHeight + 0.01, depth: 0.03 }, 0.005), { at: [along, plinthHeight, hallFrontZ] }), palette.stoneDark);
  }
  const eavesHeight = plinthHeight + hallWallHeight;
  addGableRoof(works, { centreX: x, centreZ: z, eavesHeight, length: hallWidth, span: hallDepth, rise: 0.13, overhang: 0.03, roofColour: palette.steelBlue, gableColour: palette.brick });
  // A raised louvre along the ridge lets the heat out.
  works.add(placed(createBevelledBoxGeometry({ width: hallWidth * 0.5, height: 0.05, depth: 0.09 }, 0.008), { at: [x + 0.16, eavesHeight + 0.1, z] }), palette.ironDark);
  works.add(placed(createBevelledBoxGeometry({ width: hallWidth * 0.53, height: 0.015, depth: 0.13 }, 0.004), { at: [x + 0.16, eavesHeight + 0.15, z] }), palette.brass, 'metal');
  for (const along of [-0.12, 0.09, 0.3]) {
    addGaslitWindow(works, { at: [x + along, plinthHeight + 0.17, hallFrontZ], facing: 'front', width: 0.08, height: 0.11, hasArchedHead: true, frameColour: palette.ironDark });
  }
}

/** An A-frame either side, with a brass bearing where the trunnion rests. */
function addConverterFrames(works: ModelAssembly): void {
  const [x, y, z] = trunnionCentre;
  for (const side of [-1, 1]) {
    const frameX = x + side * frameOffsetX;
    for (const footZ of [-0.1, 0.1]) {
      works.add(createRodGeometry([frameX, 0, z + footZ], [frameX, y, z], 0.018, 4), palette.ironDark);
    }
    works.add(createRodGeometry([frameX, y * 0.45, z - 0.055], [frameX, y * 0.45, z + 0.055], 0.01, 4), palette.iron);
    works.add(placed(createColumnGeometry(0.034, 0.04, 0.034, 10), { at: [frameX - 0.02, y, z], turn: [0, 0, -Math.PI / 2] }), palette.brass, 'metal');
  }
  // The brick pit the steel is tapped into.
  works.add(placed(createBevelledBoxGeometry({ width: 0.24, height: 0.05, depth: 0.22 }, 0.01), { at: [x, -0.01, z + 0.02] }), palette.brick);
  works.add(placed(createBevelledBoxGeometry({ width: 0.17, height: 0.01, depth: 0.15 }, 0.003), { at: [x, 0.036, z + 0.02] }), palette.sand);
}

/** Brings the blast of air from the hall to a trunnion. */
function addAirPipe(works: ModelAssembly): void {
  const [x, y, z] = trunnionCentre;
  const pipeX = x + frameOffsetX + 0.035;
  addPipe(works, { through: [[pipeX, y, hallFrontZ], [pipeX, y, z], [pipeX - 0.03, y, z]], radius: 0.016 });
}

/** Belly, neck and lip, built about the trunnion line so that it tips about it. */
function createConverter(glowMaterial: MeshStandardMaterial): Group {
  const shell = new ModelAssembly();
  const bellyFoot = -converterBellyHeight / 2;
  const neckFoot = converterBellyHeight / 2;
  shell.add(placed(createColumnGeometry(converterRadius * 0.55, 0.07, converterRadius, 12), { at: [0, bellyFoot - 0.07, 0] }), palette.iron);
  shell.add(placed(createColumnGeometry(converterRadius, converterBellyHeight, converterRadius, 12), { at: [0, bellyFoot, 0] }), palette.iron);
  shell.add(placed(createColumnGeometry(converterRadius, converterNeckHeight, converterMouthRadius, 12), { at: [0, neckFoot, 0] }), palette.iron);
  shell.add(placed(createColumnGeometry(converterRadius * 1.07, 0.035, converterRadius * 1.07, 12), { at: [0, -0.0175, 0] }), palette.brass, 'metal');
  shell.add(placed(createColumnGeometry(converterMouthRadius * 1.15, 0.02, converterMouthRadius * 1.15, 12), { at: [0, neckFoot + converterNeckHeight - 0.01, 0] }), palette.copper, 'metal');
  shell.add(createRodGeometry([-frameOffsetX - 0.02, 0, 0], [frameOffsetX + 0.02, 0, 0], 0.02, 8), palette.steelBlue, 'metal');
  const glow = new ModelAssembly();
  glow.add(placed(createColumnGeometry(converterMouthRadius * 0.9, 0.012, converterMouthRadius * 0.9, 12), { at: [0, neckFoot + converterNeckHeight + 0.004, 0] }), palette.furnaceOrange);

  const group = new Group();
  group.name = 'converter';
  group.add(shell.buildGroup('converter shell'), glow.buildSingleMesh('converter glow', glowMaterial));
  group.position.set(...trunnionCentre);
  group.rotation.x = converterLeanRadians;
  return group;
}

/** Where the mouth is at the middle of its swing: the sparks fly up from there. */
function mouthAtRest(): Vec3 {
  const reach = converterBellyHeight / 2 + converterNeckHeight;
  const [x, y, z] = trunnionCentre;
  return [x, y + Math.cos(converterLeanRadians) * reach, z + Math.sin(converterLeanRadians) * reach];
}

/** The hall's tall doorway, lit from within by the furnaces. */
function createGlowingDoorway(glowMaterial: MeshStandardMaterial): Group {
  const glow = new ModelAssembly();
  glow.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.18, depth: 0.012 }, 0.005), { at: [-0.3, plinthHeight, hallFrontZ + 0.004] }), palette.furnaceOrange);
  const group = new Group();
  group.name = 'doorway glow';
  group.add(glow.buildSingleMesh('doorway glow', glowMaterial));
  return group;
}

/** Finished beams, each layer laid across the one below. */
function addBeamStack(works: ModelAssembly, at: Vec3): void {
  const [x, y, z] = at;
  const layerHeight = 0.026;
  for (let layer = 0; layer < 3; layer += 1) {
    const isCrosswise = layer % 2 === 1;
    for (const offset of [-0.05, 0, 0.05]) {
      const beam = createBevelledBoxGeometry({ width: isCrosswise ? 0.026 : 0.2, height: layerHeight - 0.003, depth: isCrosswise ? 0.17 : 0.026 }, 0.003);
      works.add(placed(beam, { at: [x + (isCrosswise ? offset : 0), y + layer * layerHeight, z + (isCrosswise ? 0 : offset)] }), palette.steelBlue, 'metal');
    }
  }
}

function addCoalHeap(works: ModelAssembly): void {
  works.add(placed(createRockMassGeometry({ size: [0.05, 0.04, 0.06], seed: 72, flatBottom: true, pointCount: 16 }), { at: [0.4, 0, 0.36] }), palette.coalBlack);
  works.add(placed(createRockMassGeometry({ size: [0.045, 0.035, 0.045], seed: 73, flatBottom: true, pointCount: 14 }), { at: [-0.08, 0, 0.38] }), palette.coalBlack);
}
