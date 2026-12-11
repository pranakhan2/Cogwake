// The station: a plaster booking hall with a slate roof and a clock tower
// under a patina spire, a stone platform along the front sheltered by a
// copper canopy on iron columns. The track is expected to run along x in
// front of the platform edge (see trackCentreZ). The clock's hands keep
// turning whether or not trains are calling.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { SpinningPart } from '../animation/SpinningPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createDiscGeometry, createRingGeometry } from '../parts/basicSolids';
import { addDoor } from '../parts/door';
import { addGableRoof } from '../parts/gableRoof';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { addGasLamp } from '../parts/gasLamp';
import { addBarrel, addCrate } from '../parts/cargo';
import { addFoundation } from '../parts/foundation';

/** Where the rails are expected to pass, along x, for the world renderer and the trains. */
export const trackCentreZ = 0.24;

const plinthHeight = 0.05;
const hallWidth = 0.78;
const hallDepth = 0.3;
const hallCentreZ = -0.29;
const wallHeight = 0.3;
const eavesHeight = plinthHeight + wallHeight;
const hallFrontZ = hallCentreZ + hallDepth / 2;
const platformHeight = 0.07;
const platformFrontZ = 0.09;
const towerWidth = 0.17;
const towerTop = 0.82;
const clockHeight = 0.7;
const clockFaceZ = hallCentreZ + towerWidth / 2 + 0.012;
const canopyWidth = 0.5;

export function createStationModel(): GameModel {
  const station = new ModelAssembly({ groundShadeHeight: 0.12, seed: 11 });
  addFoundation(station, { width: hallWidth + 0.05, depth: hallDepth + 0.05, height: plinthHeight, centreZ: hallCentreZ });
  station.add(placed(createBevelledBoxGeometry({ width: hallWidth, height: 0.08, depth: hallDepth }, 0.01), { at: [0, plinthHeight, hallCentreZ] }), palette.brick);
  station.add(placed(createBevelledBoxGeometry({ width: hallWidth - 0.012, height: wallHeight - 0.08, depth: hallDepth - 0.012 }, 0.01), { at: [0, plinthHeight + 0.08, hallCentreZ] }), palette.cream);
  addGableRoof(station, {
    centreX: 0,
    centreZ: hallCentreZ,
    eavesHeight,
    length: hallWidth,
    span: hallDepth,
    rise: 0.13,
    overhang: 0.04,
    roofColour: palette.roofSlate,
    gableColour: palette.cream,
  });
  addClockTower(station);

  addDoor(station, { at: [0, plinthHeight, hallFrontZ], facing: 'front', width: 0.09, height: 0.19, colour: palette.patinaTeal });
  for (const x of [-0.31, -0.2, 0.2, 0.31]) {
    addGaslitWindow(station, { at: [x, plinthHeight + 0.17, hallFrontZ], facing: 'front', width: 0.06, height: 0.1, hasArchedHead: true });
  }
  addPlatform(station);
  addCanopy(station);
  addGasLamp(station, [-0.38, platformHeight, platformFrontZ - 0.05], 0.24);
  addGasLamp(station, [0.38, platformHeight, platformFrontZ - 0.05], 0.24);
  addBench(station, -0.32);
  addBench(station, 0.32);
  addCrate(station, [0.06, platformHeight, -0.07], 0.06, 0.3);
  addBarrel(station, [0.39, 0, -0.38], 0.09);

  const clockHands = createClockHands();
  const object = new Group();
  object.name = 'station';
  object.add(station.buildGroup('station body'), clockHands);
  // One turn a minute: slow enough to feel like a clock, quick enough to notice.
  return createGameModel({ object, animators: [new SpinningPart(clockHands, 'z', -(Math.PI * 2) / 60, 1)] });
}

function addClockTower(station: ModelAssembly): void {
  const towerBase = eavesHeight - 0.05;
  const shaftHeight = towerTop - towerBase;
  station.add(placed(createBevelledBoxGeometry({ width: towerWidth, height: shaftHeight, depth: towerWidth }, 0.012), { at: [0, towerBase, hallCentreZ] }), palette.cream);
  for (const height of [towerBase + 0.1, towerTop - 0.02]) {
    station.add(placed(createBevelledBoxGeometry({ width: towerWidth + 0.025, height: 0.025, depth: towerWidth + 0.025 }, 0.006), { at: [0, height, hallCentreZ] }), palette.brass, 'metal');
  }
  const spireHeight = 0.22;
  const spire = createColumnGeometry(towerWidth * 0.78, spireHeight, 0.004, 4);
  station.add(placed(spire, { at: [0, towerTop, hallCentreZ], turn: [0, Math.PI / 4, 0] }), palette.patinaTeal, 'metal');
  station.add(placed(createColumnGeometry(0.008, 0.08, 0.002, 5), { at: [0, towerTop + spireHeight - 0.02, hallCentreZ] }), palette.brassLight, 'metal');

  // Clock faces: the front one carries the turning hands; the sides are plain.
  for (const facing of ['front', 'left', 'right'] as const) {
    const turnAboutY = facing === 'front' ? 0 : facing === 'left' ? -Math.PI / 2 : Math.PI / 2;
    const outwards = towerWidth / 2 + 0.006;
    const at = [Math.sin(turnAboutY) * outwards, clockHeight, hallCentreZ + Math.cos(turnAboutY) * outwards] as const;
    station.add(placed(createDiscGeometry(0.06, 0.012, 16), { at, turn: [0, turnAboutY, 0] }), palette.cream);
    station.add(placed(createRingGeometry(0.062, 0.01, 16), { at, turn: [0, turnAboutY, 0] }), palette.brass, 'metal');
  }
}

function addPlatform(station: ModelAssembly): void {
  const platformBackZ = hallFrontZ - 0.02;
  const depth = platformFrontZ - platformBackZ;
  station.add(placed(createBevelledBoxGeometry({ width: 0.88, height: platformHeight + 0.06, depth }, 0.012), { at: [0, -0.06, platformBackZ + depth / 2] }), palette.stoneLight);
  station.add(placed(createBevelledBoxGeometry({ width: 0.88, height: 0.012, depth: 0.025 }, 0.004), { at: [0, platformHeight, platformFrontZ - 0.015] }), palette.cream);
}

function addCanopy(station: ModelAssembly): void {
  const columnZ = platformFrontZ - 0.055;
  const canopyHeight = eavesHeight - 0.03;
  for (const x of [-0.22, 0, 0.22]) {
    station.add(placed(createColumnGeometry(0.012, canopyHeight - platformHeight - 0.04, 0.012, 6), { at: [x, platformHeight, columnZ] }), palette.ironDark);
    station.add(placed(createColumnGeometry(0.022, 0.04, 0.01, 6), { at: [x, canopyHeight - 0.045, columnZ] }), palette.brass, 'metal');
  }
  const canopyDepth = columnZ - hallFrontZ + 0.07;
  const canopy = createBevelledBoxGeometry({ width: canopyWidth, height: 0.02, depth: canopyDepth }, 0.006);
  canopy.translate(0, 0, canopyDepth / 2);
  canopy.rotateX(0.18);
  station.add(placed(canopy, { at: [0, canopyHeight + 0.02, hallFrontZ] }), palette.copper, 'metal');
  const valance = createBevelledBoxGeometry({ width: canopyWidth, height: 0.025, depth: 0.012 }, 0.004);
  const valanceDrop = Math.sin(0.18) * canopyDepth;
  station.add(placed(valance, { at: [0, canopyHeight - valanceDrop - 0.005, hallFrontZ + canopyDepth * Math.cos(0.18)] }), palette.brass, 'metal');
}

function addBench(station: ModelAssembly, x: number): void {
  const z = hallFrontZ + 0.04;
  station.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.012, depth: 0.035 }, 0.003), { at: [x, platformHeight + 0.03, z] }), palette.timberLight);
  station.add(placed(createBevelledBoxGeometry({ width: 0.12, height: 0.035, depth: 0.01 }, 0.003), { at: [x, platformHeight + 0.04, z - 0.018] }), palette.timberLight);
  for (const side of [-1, 1]) {
    station.add(placed(createBevelledBoxGeometry({ width: 0.01, height: 0.03, depth: 0.03 }, 0.002), { at: [x + side * 0.05, platformHeight, z] }), palette.ironDark);
  }
}

function createClockHands(): Group {
  const hands = new ModelAssembly();
  hands.add(placed(createBevelledBoxGeometry({ width: 0.008, height: 0.05, depth: 0.004 }, 0.001), { at: [0, -0.004, 0] }), palette.ironDark);
  hands.add(placed(createBevelledBoxGeometry({ width: 0.01, height: 0.035, depth: 0.004 }, 0.001), { at: [0, -0.004, 0.003], turn: [0, 0, -2.1] }), palette.ironDark);
  const group = hands.buildGroup('clock hands');
  group.position.set(0, clockHeight, clockFaceZ);
  return group;
}
