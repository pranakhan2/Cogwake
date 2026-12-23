// The brickworks: a great domed kiln, banded in iron, its fire holes glowing
// round the foot; behind it the tallest chimney on the island, and beside it
// an open tin-roofed drying shed. Pale clay blocks go in on one side and
// stacks of red bricks wait on the other, by a heap of coal.

import { Group, MeshStandardMaterial } from 'three';
import { GlowFlicker } from '../animation/GlowFlicker';
import { SmokePlume } from '../animation/SmokePlume';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed, type Vec3 } from '../assembly/placement';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createColumnGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addSmokestack } from '../parts/chimney';
import { addFoundation } from '../parts/foundation';
import { createRockMassGeometry } from '../parts/rockMass';

const plinthHeight = 0.04;
const kilnCentre: Vec3 = [-0.16, 0, -0.06];
const kilnRadius = 0.25;
const kilnWallHeight = 0.2;
const domeRise = 0.19;
const kilnSides = 14;
const fireHoleAngles = [-0.75, 0, 0.75] as const;
const chimneyFoot: Vec3 = [-0.26, 0, -0.36];
const chimneyHeight = 1.32;
const shedCentre: Vec3 = [0.27, 0, -0.18];
const shedSize = { width: 0.32, depth: 0.4, height: 0.25 };

export function createBrickworksModel(): GameModel {
  const works = new ModelAssembly({ groundShadeHeight: 0.12, seed: 81 });
  addFoundation(works, { width: 0.88, depth: 0.7, height: plinthHeight, centreX: 0, centreZ: -0.08 });
  addKiln(works);
  const chimneyTop = addSmokestack(works, { at: chimneyFoot, height: chimneyHeight, width: 0.13, colour: palette.brick });
  addDryingShed(works);
  addBrickStack(works, [0.13, 0, 0.32], 3);
  addBrickStack(works, [0.33, 0, 0.3], 2);
  works.add(placed(createRockMassGeometry({ size: [0.075, 0.05, 0.065], seed: 82, flatBottom: true, pointCount: 18 }), { at: [-0.33, 0, 0.32] }), palette.coalBlack);

  const glowMaterial = new MeshStandardMaterial({ color: palette.furnaceOrange, emissive: palette.furnaceOrange, roughness: 0.6, flatShading: true });
  const smoke = new SmokePlume({ vents: [chimneyTop], puffRadius: 0.075, riseHeight: 0.75, lifetimeSeconds: 3.8, colour: palette.smokeDark, fadeColour: palette.stoneLight, puffsPerVent: 9 });

  const object = new Group();
  object.name = 'brickworks';
  object.add(works.buildGroup('brickworks body'), createFireHoles(glowMaterial), smoke.mesh);
  return createGameModel({ object, animators: [new GlowFlicker(glowMaterial, 0.45, 1.8), smoke], ownedMaterials: [glowMaterial] });
}

/** A round brick wall under a stepped dome, with iron hoops to keep the heat from bursting it. */
function addKiln(works: ModelAssembly): void {
  const [x, , z] = kilnCentre;
  const wallTop = plinthHeight + kilnWallHeight;
  works.add(placed(createColumnGeometry(kilnRadius, kilnWallHeight, kilnRadius * 0.97, kilnSides), { at: [x, plinthHeight, z] }), palette.brick);
  const courses = 4;
  for (let course = 0; course < courses; course += 1) {
    const radiusAt = (share: number) => kilnRadius * 0.97 * Math.cos((share * Math.PI) / 2.35);
    const heightAt = (share: number) => domeRise * Math.sin((share * Math.PI) / 2);
    const [from, to] = [course / courses, (course + 1) / courses];
    works.add(placed(createColumnGeometry(radiusAt(from), heightAt(to) - heightAt(from), radiusAt(to), kilnSides), { at: [x, wallTop + heightAt(from), z] }), course % 2 === 0 ? palette.brick : palette.copperDark);
  }
  for (const up of [0.05, 0.17]) {
    works.add(placed(createColumnGeometry(kilnRadius * 1.03, 0.018, kilnRadius * 1.03, kilnSides), { at: [x, plinthHeight + up, z] }), palette.ironDark);
  }
  works.add(placed(createColumnGeometry(0.05, 0.035, 0.04, 10), { at: [x, wallTop + domeRise - 0.005, z] }), palette.brass, 'metal');
  // The flue that carries the smoke to the chimney.
  works.add(createRodGeometry([x, wallTop, z - 0.1], [chimneyFoot[0], wallTop, chimneyFoot[2]], 0.045, 8), palette.brick);
}

/** Arched stoke holes round the front of the kiln, lit from within. */
function createFireHoles(glowMaterial: MeshStandardMaterial): Group {
  const [x, , z] = kilnCentre;
  const glow = new ModelAssembly();
  for (const angle of fireHoleAngles) {
    const reach = kilnRadius * 1.0;
    glow.add(placed(createBevelledBoxGeometry({ width: 0.075, height: 0.085, depth: 0.03 }, 0.01), { at: [x + Math.sin(angle) * reach, plinthHeight + 0.012, z + Math.cos(angle) * reach], turn: [0, angle, 0] }), palette.furnaceOrange);
  }
  const group = new Group();
  group.name = 'fire holes';
  group.add(glow.buildSingleMesh('fire hole glow', glowMaterial));
  return group;
}

/** Four posts and a tin roof over shelves of clay blocks, waiting their turn in the fire. */
function addDryingShed(works: ModelAssembly): void {
  const [x, , z] = shedCentre;
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      const post = createBevelledBoxGeometry({ width: 0.026, height: shedSize.height, depth: 0.026 }, 0.004);
      works.add(placed(post, { at: [x + sideX * (shedSize.width / 2 - 0.02), plinthHeight, z + sideZ * (shedSize.depth / 2 - 0.02)] }), palette.timberDark);
    }
  }
  const roof = createBevelledBoxGeometry({ width: shedSize.width + 0.07, height: 0.02, depth: shedSize.depth + 0.07 }, 0.005);
  works.add(placed(roof, { at: [x, plinthHeight + shedSize.height, z], turn: [0.1, 0, 0] }), palette.patinaTeal, 'metal');
  for (const shelf of [0, 1]) {
    const up = plinthHeight + 0.02 + shelf * 0.1;
    works.add(placed(createBevelledBoxGeometry({ width: shedSize.width - 0.06, height: 0.012, depth: shedSize.depth - 0.05 }, 0.003), { at: [x, up, z] }), palette.timberLight);
    for (const along of [-0.12, 0, 0.12]) {
      works.add(placed(createBevelledBoxGeometry({ width: shedSize.width - 0.1, height: 0.05, depth: 0.07 }, 0.006), { at: [x, up + 0.012, z + along] }), palette.clay);
    }
  }
}

/** Finished bricks on a pallet, every layer laid across the one below. */
function addBrickStack(works: ModelAssembly, at: Vec3, layers: number): void {
  const [x, y, z] = at;
  const layerHeight = 0.036;
  works.add(placed(createBevelledBoxGeometry({ width: 0.16, height: 0.016, depth: 0.13 }, 0.003), { at: [x, y, z] }), palette.timberDark);
  for (let layer = 0; layer < layers; layer += 1) {
    const isCrosswise = layer % 2 === 1;
    for (const offset of [-0.047, 0, 0.047]) {
      const brick = createBevelledBoxGeometry({ width: isCrosswise ? 0.04 : 0.14, height: layerHeight - 0.004, depth: isCrosswise ? 0.11 : 0.034 }, 0.004);
      works.add(placed(brick, { at: [x + (isCrosswise ? offset : 0), y + 0.016 + layer * layerHeight, z + (isCrosswise ? 0 : offset * 0.8)] }), layer % 2 === 0 ? palette.brick : palette.roofRed);
    }
  }
}
