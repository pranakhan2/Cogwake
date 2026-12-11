// The smelter: the tallest thing on the island. A brick casting hall with
// gaslit windows, a fat banded blast furnace whose mouth and molten runner
// glow and flicker while iron is made, copper pipes, a pair of meshing gears
// on the wall and a towering banded smokestack trailing dark smoke.

import { Group, MeshStandardMaterial } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { GlowFlicker } from '../animation/GlowFlicker';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createDiscGeometry } from '../parts/basicSolids';
import { addSmokestack } from '../parts/chimney';
import { addFoundation } from '../parts/foundation';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { createGearGeometry } from '../parts/gear';
import { addPipe } from '../parts/pipe';

const plinthHeight = 0.04;
const hallWidth = 0.4;
const hallDepth = 0.5;
const hallCentre: Vec3 = [-0.2, 0, -0.14];
const hallWallHeight = 0.34;
const furnaceCentre: Vec3 = [0.2, 0, 0.1];
const furnaceHeight = 0.5;
const furnaceBottomRadius = 0.15;
const stackFoot: Vec3 = [0.24, 0, -0.28];
const smokestackTotalHeight = 1.6;
const hallFrontZ = hallCentre[2] + hallDepth / 2;
const largeGearRadius = 0.065;
const smallGearRadius = 0.04;
// The large gear fills the front gable like a rose window.
const largeGearCentre: Vec3 = [hallCentre[0], plinthHeight + hallWallHeight + 0.055, hallFrontZ + 0.02];

export function createSmelterModel(): GameModel {
  const smelter = new ModelAssembly({ groundShadeHeight: 0.12, seed: 59 });
  addCastingHall(smelter);
  addBlastFurnace(smelter);
  const stackTop = addSmokestack(smelter, { at: stackFoot, height: smokestackTotalHeight - 0.03 - 0.05, width: 0.11, colour: palette.brick });
  addFurnacePipes(smelter);
  addPigIronStack(smelter, [-0.3, 0, 0.3]);

  const furnaceGlowMaterial = new MeshStandardMaterial({ color: palette.furnaceOrange, emissive: palette.furnaceOrange, roughness: 0.6, flatShading: true });
  const furnaceGlow = createFurnaceGlow(furnaceGlowMaterial);
  const gears = createMeshingGears();
  const smoke = new SmokePlume({
    vents: [stackTop],
    puffRadius: 0.075,
    riseHeight: 0.8,
    lifetimeSeconds: 3.6,
    colour: palette.smokeDark,
    fadeColour: palette.stoneLight,
    puffsPerVent: 10,
  });

  const object = new Group();
  object.name = 'smelter';
  object.add(smelter.buildGroup('smelter body'), furnaceGlow, gears.large, gears.small, smoke.mesh);
  return createGameModel({
    object,
    animators: [
      new GlowFlicker(furnaceGlowMaterial, 0.4, 2.2),
      new SpinningPart(gears.large, 'z', 1.2),
      // The small gear meshes with the large one, so it turns the other way, faster by the ratio of their sizes.
      new SpinningPart(gears.small, 'z', -1.2 * (largeGearRadius / smallGearRadius)),
      smoke,
    ],
    ownedMaterials: [furnaceGlowMaterial],
  });
}

function addCastingHall(smelter: ModelAssembly): void {
  const [x, , z] = hallCentre;
  addFoundation(smelter, { width: hallWidth + 0.04, depth: hallDepth + 0.04, height: plinthHeight, centreX: x, centreZ: z });
  smelter.add(placed(createBevelledBoxGeometry({ width: hallWidth, height: hallWallHeight, depth: hallDepth }, 0.012), { at: [x, plinthHeight, z] }), palette.brick);
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      const pier = createBevelledBoxGeometry({ width: 0.04, height: hallWallHeight + 0.01, depth: 0.04 }, 0.006);
      smelter.add(placed(pier, { at: [x + sideX * (hallWidth / 2 - 0.01), plinthHeight, z + sideZ * (hallDepth / 2 - 0.01)] }), palette.stoneDark);
    }
  }
  const eavesHeight = plinthHeight + hallWallHeight;
  addGableRoof(smelter, {
    centreX: x,
    centreZ: z,
    eavesHeight,
    length: hallDepth,
    span: hallWidth,
    rise: 0.15,
    overhang: 0.035,
    roofColour: palette.roofSlate,
    gableColour: palette.brick,
    ridgeRunsFrontToBack: true,
  });
  // A raised louvre along the ridge lets the furnace heat out.
  smelter.add(placed(createBevelledBoxGeometry({ width: 0.08, height: 0.05, depth: hallDepth * 0.6 }, 0.008), { at: [x, eavesHeight + 0.12, z] }), palette.ironDark);
  smelter.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.015, depth: hallDepth * 0.64 }, 0.004), { at: [x, eavesHeight + 0.17, z] }), palette.copper, 'metal');

  const frontZ = z + hallDepth / 2;
  addGaslitWindow(smelter, { at: [x - 0.08, plinthHeight + 0.2, frontZ], facing: 'front', width: 0.08, height: 0.14, hasArchedHead: true, frameColour: palette.ironDark });
  addGaslitWindow(smelter, { at: [x + 0.08, plinthHeight + 0.2, frontZ], facing: 'front', width: 0.08, height: 0.14, hasArchedHead: true, frameColour: palette.ironDark });
  for (const along of [-0.15, 0.15]) {
    addGaslitWindow(smelter, { at: [x - hallWidth / 2, plinthHeight + 0.22, z + along - 0.03], facing: 'left', width: 0.07, height: 0.1, hasArchedHead: true, frameColour: palette.ironDark });
  }
  // Axle bosses for the gears on the side wall.
  smelter.add(placed(createDiscGeometry(0.02, 0.04, 8), { at: largeGearCentre }), palette.ironDark);
  smelter.add(placed(createDiscGeometry(0.016, 0.04, 8), { at: smallGearPosition() }), palette.ironDark);
}

function addBlastFurnace(smelter: ModelAssembly): void {
  const [x, , z] = furnaceCentre;
  smelter.add(placed(createColumnGeometry(furnaceBottomRadius + 0.02, 0.05, furnaceBottomRadius + 0.02, 8), { at: [x, 0, z] }), palette.stoneDark);
  smelter.add(placed(createColumnGeometry(furnaceBottomRadius, furnaceHeight, furnaceBottomRadius * 0.62, 8), { at: [x, 0.05, z] }), palette.stoneLight);
  const bandCount = 4;
  for (let band = 1; band <= bandCount; band += 1) {
    const share = band / (bandCount + 1);
    const radius = furnaceBottomRadius + (furnaceBottomRadius * 0.62 - furnaceBottomRadius) * share;
    smelter.add(placed(createColumnGeometry(radius + 0.008, 0.022, radius + 0.008, 8), { at: [x, 0.05 + furnaceHeight * share - 0.011, z] }), palette.copper, 'metal');
  }
  const topRadius = furnaceBottomRadius * 0.62;
  const furnaceTop = 0.05 + furnaceHeight;
  smelter.add(placed(createColumnGeometry(topRadius + 0.02, 0.04, topRadius + 0.01, 8), { at: [x, furnaceTop, z] }), palette.brass, 'metal');
  smelter.add(placed(createColumnGeometry(topRadius * 0.7, 0.06, topRadius * 0.4, 8), { at: [x, furnaceTop + 0.04, z] }), palette.ironDark);
  // The arched tap-hole surround at the furnace's foot, facing the front.
  smelter.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.12, depth: 0.06 }, 0.01), { at: [x, 0.03, z + furnaceBottomRadius - 0.02] }), palette.brick);
  // Sand casting beds in front, where the molten iron runs.
  smelter.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.02, depth: 0.2 }, 0.006), { at: [x, 0, z + furnaceBottomRadius + 0.12] }), palette.sand);
}

function addFurnacePipes(smelter: ModelAssembly): void {
  const [furnaceX, , furnaceZ] = furnaceCentre;
  const furnaceTop = 0.05 + furnaceHeight;
  addPipe(smelter, {
    through: [
      [furnaceX - 0.04, furnaceTop - 0.04, furnaceZ - 0.05],
      [furnaceX - 0.04, furnaceTop + 0.08, furnaceZ - 0.05],
      [hallCentre[0] + hallWidth / 2 - 0.04, furnaceTop + 0.08, furnaceZ - 0.05],
      [hallCentre[0] + hallWidth / 2 - 0.04, plinthHeight + hallWallHeight + 0.04, furnaceZ - 0.05],
    ],
    radius: 0.018,
  });
  addPipe(smelter, {
    through: [
      [furnaceX + 0.03, furnaceTop - 0.06, furnaceZ - 0.07],
      [stackFoot[0] - 0.02, furnaceTop - 0.06, stackFoot[2] + 0.06],
    ],
    radius: 0.022,
    colour: palette.copperDark,
  });
}

function addPigIronStack(smelter: ModelAssembly, at: Vec3): void {
  const [x, y, z] = at;
  for (let layer = 0; layer < 3; layer += 1) {
    const crosswise = layer % 2 === 1;
    for (let ingot = 0; ingot < 3; ingot += 1) {
      const offset = (ingot - 1) * 0.035;
      const bar = createBevelledBoxGeometry({ width: crosswise ? 0.03 : 0.1, height: 0.022, depth: crosswise ? 0.1 : 0.03 }, 0.006);
      smelter.add(placed(bar, { at: [x + (crosswise ? offset : 0), y + layer * 0.022, z + (crosswise ? 0 : offset)] }), palette.iron);
    }
  }
}

function createFurnaceGlow(material: MeshStandardMaterial): Group {
  const [x, , z] = furnaceCentre;
  const glow = new ModelAssembly();
  glow.add(placed(createBevelledBoxGeometry({ width: 0.075, height: 0.09, depth: 0.012 }, 0.006), { at: [x, 0.04, z + furnaceBottomRadius + 0.012] }), palette.furnaceOrange);
  // Molten charge glowing in the furnace's open throat, seen from above.
  glow.add(placed(createColumnGeometry(furnaceBottomRadius * 0.62 * 0.55, 0.012, furnaceBottomRadius * 0.62 * 0.55, 8), { at: [x, 0.05 + furnaceHeight + 0.095, z] }), palette.furnaceOrange);
  glow.add(placed(createBevelledBoxGeometry({ width: 0.035, height: 0.012, depth: 0.18 }, 0.004), { at: [x, 0.015, z + furnaceBottomRadius + 0.12] }), palette.furnaceOrange);
  glow.add(placed(createBevelledBoxGeometry({ width: 0.11, height: 0.008, depth: 0.03 }, 0.003), { at: [x, 0.016, z + furnaceBottomRadius + 0.18] }), palette.furnaceOrange);
  const group = new Group();
  group.name = 'furnace glow';
  group.add(glow.buildSingleMesh('furnace glow', material));
  return group;
}

function smallGearPosition(): Vec3 {
  // Placed down and to the right of the large gear, so their teeth just interlock.
  const centreDistance = (largeGearRadius + smallGearRadius) * 0.9;
  return [largeGearCentre[0] + centreDistance * 0.85, largeGearCentre[1] - centreDistance * 0.53, largeGearCentre[2] + 0.004];
}

function createMeshingGears(): { large: Group; small: Group } {
  const large = new ModelAssembly();
  large.add(createGearGeometry({ radius: largeGearRadius, toothCount: 12, thickness: 0.018, holeCount: 5 }), palette.brass, 'metal');
  const small = new ModelAssembly();
  small.add(createGearGeometry({ radius: smallGearRadius, toothCount: 8, thickness: 0.018, holeCount: 3 }), palette.copper, 'metal');
  const largeGroup = large.buildGroup('large gear');
  const smallGroup = small.buildGroup('small gear');
  largeGroup.position.set(...largeGearCentre);
  smallGroup.position.set(...smallGearPosition());
  return { large: largeGroup, small: smallGroup };
}
