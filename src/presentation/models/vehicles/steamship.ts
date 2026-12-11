// The steamship: a paddle steamer with a dark iron hull over red antifouling,
// a brass gunwale, a cream deckhouse lined with glowing portholes, a teal
// wheelhouse, two tall raked copper funnels and a paddle wheel on each side.
// The paddles turn and the funnels smoke while it steams; it always rocks
// gently on the swell. Origin: at the waterline, mid-ship. Front: +z.

import { Group } from 'three';
import { vehicleDefinitions } from '../../../game-data/vehicles';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { BobbingOnWater } from '../animation/BobbingOnWater';
import { RollingWheels } from '../animation/RollingWheels';
import { SmokePlume } from '../animation/SmokePlume';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { addCrate, addBarrel } from '../parts/cargo';
import { addFlag } from '../parts/flag';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { addPorthole } from '../parts/porthole';
import { addSpokedWheel } from '../parts/spokedWheel';
import { createHullSliceGeometry } from './shipHull';

const hullOutline = { length: 1.56, beam: 0.42 };
const keelDepth = 0.11;
const deckHeight = 0.1;
const deckhouseWidth = 0.26;
const deckhouseHeight = 0.13;
const deckhouseBack = -0.5;
const deckhouseFront = 0.16;
const paddleWheelRadius = 0.13;
const paddleAxle: Vec3 = [0, 0.06, -0.04];
const funnelZs = [-0.12, -0.33] as const;

export function createSteamshipModel(): GameModel {
  const ship = new ModelAssembly({ seed: 73 });
  addHull(ship);
  addDeckhouse(ship);
  addWheelhouse(ship);
  const funnelTops = funnelZs.map((z) => addFunnel(ship, z));
  addPaddleBoxes(ship);
  addForeDeck(ship);
  addAfterDeckCargo(ship);

  const paddleWheels = createPaddleWheels();
  const smoke = new SmokePlume({
    vents: funnelTops,
    puffRadius: 0.06,
    riseHeight: 0.5,
    lifetimeSeconds: 2.6,
    colour: palette.smokeDark,
    fadeColour: palette.smokeLight,
    puffsPerVent: 8,
    trailBehindDistance: 0.9,
  });

  // The ship rocks inside its object, so the world's own placement and heading stay untouched.
  const floatingHull = new Group();
  floatingHull.name = 'floating hull';
  floatingHull.add(ship.buildGroup('steamship body'), paddleWheels, smoke.mesh);
  const object = new Group();
  object.name = 'steamship';
  object.add(floatingHull);
  return createGameModel({
    object,
    animators: [
      new RollingWheels([{ part: paddleWheels, radius: paddleWheelRadius * 1.6 }], vehicleDefinitions.steamship.speedTilesPerSecond),
      new BobbingOnWater(floatingHull, 0.03, 0.008),
      smoke,
    ],
    spinUpRate: 1.2,
  });
}

function addHull(ship: ModelAssembly): void {
  ship.add(createHullSliceGeometry(hullOutline, -keelDepth, 0.012, 0.45), palette.roofRed);
  ship.add(createHullSliceGeometry(hullOutline, 0.012, deckHeight - 0.012, 0), palette.ironDark);
  const gunwale = createHullSliceGeometry({ length: hullOutline.length + 0.02, beam: hullOutline.beam + 0.02 }, deckHeight - 0.014, deckHeight + 0.012, 0);
  ship.add(gunwale, palette.brass, 'metal');
  ship.add(createHullSliceGeometry({ length: hullOutline.length - 0.04, beam: hullOutline.beam - 0.04 }, deckHeight + 0.012, deckHeight + 0.018, 0), palette.timberLight);
  // Deck planking: darker seams running fore and aft.
  for (const x of [-0.12, -0.06, 0.06, 0.12]) {
    const seamLength = hullOutline.length * (0.78 - Math.abs(x) * 1.6);
    ship.add(placed(createBevelledBoxGeometry({ width: 0.006, height: 0.003, depth: seamLength }, 0.001), { at: [x, deckHeight + 0.018, 0.02] }), palette.timber);
  }
  // A row of portholes along the hull sides.
  for (const z of [-0.5, -0.36, 0.22, 0.36]) {
    for (const side of ['left', 'right'] as const) {
      const sideX = side === 'left' ? -hullOutline.beam / 2 : hullOutline.beam / 2;
      addPorthole(ship, { at: [sideX, 0.055, z], facing: side, radius: 0.018 });
    }
  }
}

function addDeckhouse(ship: ModelAssembly): void {
  const depth = deckhouseFront - deckhouseBack;
  const centreZ = (deckhouseFront + deckhouseBack) / 2;
  const floor = deckHeight + 0.018;
  ship.add(placed(createBevelledBoxGeometry({ width: deckhouseWidth, height: deckhouseHeight, depth }, 0.014), { at: [0, floor, centreZ] }), palette.cream);
  const roofHeight = floor + deckhouseHeight;
  ship.add(placed(createBevelledBoxGeometry({ width: deckhouseWidth + 0.04, height: 0.018, depth: depth + 0.04 }, 0.006), { at: [0, roofHeight, centreZ] }), palette.timberDark);
  addLifeboat(ship, [0.075, roofHeight + 0.018, deckhouseBack + 0.12]);
  ship.add(placed(createBevelledBoxGeometry({ width: deckhouseWidth + 0.046, height: 0.01, depth: depth + 0.046 }, 0.003), { at: [0, roofHeight + 0.012, centreZ] }), palette.brass, 'metal');
  for (let porthole = 0; porthole < 5; porthole += 1) {
    const z = deckhouseBack + 0.07 + porthole * 0.13;
    for (const side of ['left', 'right'] as const) {
      const sideX = side === 'left' ? -deckhouseWidth / 2 : deckhouseWidth / 2;
      addPorthole(ship, { at: [sideX, floor + deckhouseHeight * 0.55, z], facing: side, radius: 0.022, hasRivets: porthole % 2 === 0 });
    }
  }
  // Lifebuoys hung on the deckhouse ends.
  for (const z of [deckhouseBack - 0.002, deckhouseFront + 0.002]) {
    const facingTurn = z > 0 ? 0 : Math.PI;
    ship.add(placed(createRingGeometry(0.03, 0.01, 10), { at: [0.07, floor + 0.07, z], turn: [0, facingTurn, 0] }), palette.roofRed);
  }
}

function addWheelhouse(ship: ModelAssembly): void {
  const floor = deckHeight + 0.018 + deckhouseHeight + 0.03;
  const centreZ = deckhouseFront - 0.09;
  const size = { width: 0.17, height: 0.1, depth: 0.14 };
  ship.add(placed(createBevelledBoxGeometry(size, 0.012), { at: [0, floor, centreZ] }), palette.patinaTeal);
  addGableRoof(ship, {
    centreX: 0,
    centreZ,
    eavesHeight: floor + size.height,
    length: size.depth,
    span: size.width,
    rise: 0.035,
    overhang: 0.02,
    roofColour: palette.copper,
    gableColour: palette.patinaTeal,
    ridgeRunsFrontToBack: true,
    thickness: 0.016,
  });
  for (const x of [-0.045, 0.045]) {
    addGaslitWindow(ship, { at: [x, floor + 0.065, centreZ + size.depth / 2], facing: 'front', width: 0.05, height: 0.04, frameColour: palette.brass });
  }
}

function addFunnel(ship: ModelAssembly, z: number): Vec3 {
  const foot = deckHeight + 0.018 + deckhouseHeight + 0.02;
  const height = 0.3;
  const rake = -0.12;
  const radius = 0.045;
  ship.add(placed(createColumnGeometry(radius * 1.15, height * 0.85, radius, 10), { at: [0, foot, z], turn: [rake, 0, 0] }), palette.copper, 'metal');
  const bandHeight = foot + height * 0.55;
  ship.add(placed(createColumnGeometry(radius * 1.12, 0.03, radius * 1.1, 10), { at: [0, bandHeight, z + Math.sin(rake) * height * 0.55], turn: [rake, 0, 0] }), palette.brassLight, 'metal');
  ship.add(placed(createColumnGeometry(radius * 1.02, height * 0.18, radius * 1.08, 10), { at: [0, foot + height * 0.84, z + Math.sin(rake) * height * 0.84], turn: [rake, 0, 0] }), palette.ironDark);
  return [0, foot + height + 0.01, z + Math.sin(rake) * height];
}

function addPaddleBoxes(ship: ModelAssembly): void {
  const [, axleY, axleZ] = paddleAxle;
  for (const side of [-1, 1]) {
    const x = side * (hullOutline.beam / 2 + 0.045);
    // An arched fender over the top of each wheel leaves the paddles in view.
    const fender = createRingGeometry(paddleWheelRadius + 0.02, 0.022, 10, Math.PI);
    const fenderTurn: Vec3 = [0, Math.PI / 2, 0];
    ship.add(placed(fender, { at: [x, axleY, axleZ], turn: fenderTurn, scale: [1, 1, 2.2] }), palette.patinaTeal, 'metal');
    ship.add(placed(createBevelledBoxGeometry({ width: 0.07, height: 0.016, depth: 0.3 }, 0.004), { at: [x * 0.92, deckHeight - 0.008, axleZ] }), palette.timber);
    ship.add(placed(createColumnGeometry(0.02, 0.03, 0.02, 8), { at: [x + side * 0.03, axleY, axleZ], turn: [0, 0, Math.PI / 2] }), palette.brass, 'metal');
  }
}

function addForeDeck(ship: ModelAssembly): void {
  const mastFoot: Vec3 = [0, deckHeight + 0.018, 0.42];
  ship.add(createRodGeometry(mastFoot, [0, deckHeight + 0.42, 0.42], 0.009, 5), palette.timberDark);
  addFlag(ship, { mastTop: [0, deckHeight + 0.42, 0.42], width: 0.11, height: 0.065 });
  ship.add(createRodGeometry([0, deckHeight + 0.4, 0.42], [0, deckHeight + 0.02, 0.76], 0.003, 3), palette.timberDark);
  ship.add(createRodGeometry([0, deckHeight + 0.4, 0.42], [0, deckHeight + 0.02, deckhouseFront + 0.02], 0.003, 3), palette.timberDark);
  ship.add(placed(createColumnGeometry(0.03, 0.03, 0.025, 8), { at: [0, deckHeight + 0.018, 0.6] }), palette.ironDark);
}

function addAfterDeckCargo(ship: ModelAssembly): void {
  const deck = deckHeight + 0.018;
  addCrate(ship, [-0.07, deck, -0.6], 0.09, 0.2);
  addCrate(ship, [0.06, deck, -0.62], 0.08, -0.3, palette.timber);
  addBarrel(ship, [0.08, deck, -0.54], 0.08);
}

/** A little white rowing boat carried on the deckhouse roof. */
function addLifeboat(ship: ModelAssembly, at: Vec3): void {
  const lifeboat = { length: 0.2, beam: 0.07 };
  const [x, y, z] = at;
  ship.add(placed(createHullSliceGeometry(lifeboat, 0, 0.035, 0.4), { at: [x, y + 0.012, z] }), palette.cream);
  ship.add(placed(createHullSliceGeometry({ length: 0.17, beam: 0.05 }, 0, 0.004, 0), { at: [x, y + 0.044, z] }), palette.timber);
  for (const along of [-0.05, 0.05]) {
    ship.add(placed(createBevelledBoxGeometry({ width: 0.012, height: 0.014, depth: 0.012 }, 0.003), { at: [x, y, z + along] }), palette.ironDark);
  }
}

const paddlesPerWheel = 8;

function createPaddleWheels(): Group {
  const wheels = new ModelAssembly({ seed: 79 });
  for (const side of [-1, 1]) {
    const x = side * (hullOutline.beam / 2 + 0.045);
    addSpokedWheel(wheels, { centre: [x, 0, 0], radius: paddleWheelRadius, spokeCount: paddlesPerWheel, rimThickness: 0.01, rimColour: palette.roofRed, hubColour: palette.brass, axleAlongX: true, rimFinish: 'matte' });
    for (let paddle = 0; paddle < paddlesPerWheel; paddle += 1) {
      const angle = (paddle / paddlesPerWheel) * Math.PI * 2;
      const board = createBevelledBoxGeometry({ width: 0.06, height: 0.045, depth: 0.012 }, 0.003);
      board.translate(0, -0.0225, 0);
      board.translate(0, -(paddleWheelRadius - 0.03), 0);
      board.rotateX(angle);
      wheels.add(placed(board, { at: [x, 0, 0] }), palette.timber);
    }
  }
  const group = wheels.buildSingleMeshGroup('paddle wheels', 'matte');
  group.position.set(...paddleAxle);
  return group;
}
