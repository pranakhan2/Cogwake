// The clay pit: a wet hollow banked with clay, and a brass bucket wheel on a
// timber frame that turns through it, scooping as it goes. A little copper
// boiler with a tall stack drives the wheel, and cut blocks of clay dry in
// rows under an open shed.

import { Group } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed, type Vec3 } from '../assembly/placement';
import { SmokePlume } from '../animation/SmokePlume';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createDiscGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addBoiler } from '../parts/boiler';
import { addSmokestack } from '../parts/chimney';
import { addGableRoof } from '../parts/gableRoof';
import { createRockMassGeometry } from '../parts/rockMass';
import { addSpokedWheel } from '../parts/spokedWheel';

const pitCentre: Vec3 = [-0.15, 0, 0.12];
const pitRadius = 0.25;
const bankLumpCount = 11;

const bucketWheelRadius = 0.23;
const bucketWheelCentre: Vec3 = [pitCentre[0], 0.27, pitCentre[2]];
const bucketCount = 8;
const wheelTurnsRadiansPerSecond = 0.9;
/** The frame stands this far either side of the wheel. */
const frameHalfWidth = 0.085;

const engineCentre: Vec3 = [-0.12, 0.17, -0.3];
const shedCentre: Vec3 = [0.29, 0, 0.02];
const shedWidth = 0.24;
const shedLength = 0.62;
const shedEavesHeight = 0.24;

export function createClayPitModel(): GameModel {
  const pit = new ModelAssembly({ groundShadeHeight: 0.08, seed: 81 });
  addPitAndBanks(pit);
  addWheelFrame(pit);
  const stackTop = addEngine(pit);
  addDryingShed(pit);
  addDuckboards(pit);

  const bucketWheel = createBucketWheel();
  const smoke = new SmokePlume({
    vents: [stackTop],
    puffRadius: 0.04,
    riseHeight: 0.5,
    lifetimeSeconds: 3,
    colour: palette.smokeLight,
    fadeColour: palette.steamWhite,
    puffsPerVent: 7,
  });

  const object = new Group();
  object.name = 'clay pit';
  object.add(pit.buildGroup('clay pit body'), bucketWheel, smoke.mesh);
  return createGameModel({ object, animators: [new SpinningPart(bucketWheel, 'x', wheelTurnsRadiansPerSecond), smoke] });
}

/** A dark, wet floor with clay heaped round it, lowest at the front where the barrows come in. */
function addPitAndBanks(pit: ModelAssembly): void {
  const [x, , z] = pitCentre;
  pit.add(placed(createDiscGeometry(pitRadius, 0.012, 16), { at: [x, 0.012, z], turn: [Math.PI / 2, 0, 0] }), palette.clayWet);
  pit.add(placed(createDiscGeometry(pitRadius * 0.55, 0.012, 12), { at: [x + 0.03, 0.017, z + 0.02], turn: [Math.PI / 2, 0, 0] }), mixOf(palette.clayWet, palette.seaDeep, 0.5));
  for (let lump = 0; lump < bankLumpCount; lump += 1) {
    const around = (lump / bankLumpCount) * Math.PI * 2;
    const frontness = Math.max(0, Math.sin(around));
    const height = 0.075 - frontness * 0.045;
    pit.add(
      placed(createRockMassGeometry({ size: [0.085, height, 0.07], seed: 82 + lump, flatBottom: true, pointCount: 16 }), {
        at: [x + Math.cos(around) * pitRadius, 0, z + Math.sin(around) * pitRadius],
      }),
      mixOf(palette.clay, palette.clayWet, (lump % 3) * 0.25),
    );
  }
}

/** A splayed trestle each side of the wheel, with a brass bearing on top. */
function addWheelFrame(pit: ModelAssembly): void {
  const [x, y, z] = bucketWheelCentre;
  for (const side of [-1, 1]) {
    const frameX = x + side * frameHalfWidth;
    for (const lean of [-1, 1]) {
      pit.add(createRodGeometry([frameX + side * 0.03, 0, z + lean * 0.2], [frameX, y + 0.02, z + lean * 0.015], 0.017, 4), palette.timber);
    }
    pit.add(createRodGeometry([frameX + side * 0.02, 0.1, z - 0.13], [frameX + side * 0.02, 0.1, z + 0.13], 0.011, 4), palette.timberLight);
    pit.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.045, depth: 0.055 }, 0.006), { at: [frameX, y - 0.02, z] }), palette.brass, 'metal');
  }
  pit.add(createRodGeometry([x - frameHalfWidth - 0.02, y, z], [x + frameHalfWidth + 0.02, y, z], 0.013, 6), palette.ironDark, 'metal');
}

/** The boiler on its cradle behind the pit, belted to the wheel. Returns the top of its stack. */
function addEngine(pit: ModelAssembly): Vec3 {
  const [x, y, z] = engineCentre;
  pit.add(placed(createBevelledBoxGeometry({ width: 0.38, height: 0.05, depth: 0.2 }, 0.01), { at: [x, 0, z] }), palette.brick);
  for (const side of [-1, 1]) {
    pit.add(placed(createBevelledBoxGeometry({ width: 0.04, height: 0.06, depth: 0.16 }, 0.006), { at: [x + side * 0.1, 0.045, z] }), palette.ironDark);
  }
  addBoiler(pit, { centre: engineCentre, radius: 0.08, length: 0.3, lies: 'alongX', bandCount: 3 });
  // The drive belt from the boiler's flywheel up to the wheel's axle.
  const beltX = x + 0.12;
  addSpokedWheel(pit, { radius: 0.075, spokeCount: 6, rimThickness: 0.012, rimColour: palette.iron, hubColour: palette.brass, centre: [beltX, y + 0.03, z + 0.1], axleAlongX: true });
  const [, axleY, axleZ] = bucketWheelCentre;
  for (const offset of [-0.03, 0.03]) {
    pit.add(createRodGeometry([beltX, y + 0.03 + offset, z + 0.1], [beltX, axleY + offset * 0.5, axleZ], 0.006, 4), palette.timberDark);
  }
  return addSmokestack(pit, { at: [x - 0.11, y + 0.06, z], height: 0.42, width: 0.06, colour: palette.iron });
}

/** Four posts and a tin roof over rows of clay blocks, the lower ones drier. */
function addDryingShed(pit: ModelAssembly): void {
  const [x, , z] = shedCentre;
  for (const sideX of [-1, 1]) {
    for (const along of [-1, 0, 1]) {
      const postX = x + sideX * (shedWidth / 2);
      const postZ = z + along * (shedLength / 2 - 0.02);
      pit.add(createRodGeometry([postX, 0, postZ], [postX, shedEavesHeight, postZ], 0.012, 4), palette.timberDark);
    }
  }
  addGableRoof(pit, {
    centreX: x,
    centreZ: z,
    eavesHeight: shedEavesHeight,
    length: shedLength,
    span: shedWidth,
    rise: 0.09,
    overhang: 0.035,
    roofColour: palette.patinaTeal,
    gableColour: palette.timberLight,
    ridgeRunsFrontToBack: true,
  });
  const block = { width: 0.075, height: 0.035, depth: 0.05 };
  for (let shelf = 0; shelf < 3; shelf += 1) {
    const shelfY = 0.02 + shelf * 0.07;
    pit.add(placed(createBevelledBoxGeometry({ width: shedWidth - 0.03, height: 0.012, depth: shedLength - 0.06 }, 0.002), { at: [x, shelfY, z] }), palette.timberLight);
    for (let row = 0; row < 6; row += 1) {
      for (const side of [-1, 1]) {
        const at: Vec3 = [x + side * 0.05, shelfY + 0.012, z - 0.23 + row * 0.092];
        pit.add(placed(createBevelledBoxGeometry(block, 0.006), { at }), mixOf(palette.clay, palette.clayWet, 0.15 * shelf + 0.1 * ((row + shelf) % 2)));
      }
    }
  }
}

/** Planks over the mud from the pit's front to the shed. */
function addDuckboards(pit: ModelAssembly): void {
  for (let plank = 0; plank < 7; plank += 1) {
    const at: Vec3 = [-0.2 + plank * 0.075, 0.008, 0.42 - (plank % 2) * 0.008];
    pit.add(placed(createBevelledBoxGeometry({ width: 0.05, height: 0.014, depth: 0.1 }, 0.003), { at }), plank % 2 === 0 ? palette.timberLight : palette.timber);
  }
}

function createBucketWheel(): Group {
  const wheel = new ModelAssembly({ seed: 95 });
  for (const side of [-1, 1]) {
    addSpokedWheel(wheel, { radius: bucketWheelRadius - 0.03, spokeCount: bucketCount, rimThickness: 0.012, rimColour: palette.brass, hubColour: palette.brassLight, centre: [side * 0.035, 0, 0], axleAlongX: true });
  }
  for (let bucket = 0; bucket < bucketCount; bucket += 1) {
    const angle = (bucket / bucketCount) * Math.PI * 2;
    const at: Vec3 = [0, Math.cos(angle) * (bucketWheelRadius - 0.045), Math.sin(angle) * (bucketWheelRadius - 0.045)];
    wheel.add(placed(createBevelledBoxGeometry({ width: 0.09, height: 0.05, depth: 0.06 }, 0.008), { at, turn: [angle, 0, 0] }), palette.copper, 'metal');
    wheel.add(placed(createBevelledBoxGeometry({ width: 0.074, height: 0.02, depth: 0.044 }, 0.006), { at: [0, at[1] * 1.27, at[2] * 1.27], turn: [angle, 0, 0] }), palette.clayWet);
  }
  const group = wheel.buildGroup('bucket wheel');
  group.position.set(...bucketWheelCentre);
  return group;
}
