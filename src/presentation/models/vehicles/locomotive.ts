// The locomotive: a copper-boilered tank engine with brass bands and domes,
// a tall flared smokestack, a teal cab with gaslit windows, a cowcatcher and
// a headlamp. Its two pairs of driving wheels turn as fast as it really
// rolls, the coupling rods pump and the stack puffs, harder the faster it
// goes; it stands quietly when stopped. The steel locomotive is the same
// engine in its own livery: a polished steel boiler and a deep sea-blue cab.
// Origin: on the rail top, at the middle of the engine. Front: +z.

import { Group, type Color } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { DriveRods } from '../animation/DriveRods';
import { RollingWheels } from '../animation/RollingWheels';
import { SmokePlume } from '../animation/SmokePlume';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createDiscGeometry, createDomeGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { addBoiler } from '../parts/boiler';
import { createConvexGeometry } from '../parts/convexShape';
import { addGableRoof } from '../parts/gableRoof';
import { addPorthole } from '../parts/porthole';
import { displaySpeedTilesPerSecond, type RailwayCarModel } from './railwayCar';
import { addRailwayWheelPair, railwayWheelGauge } from './railwayWheels';

const frameHeight = 0.1;
const frameWidth = 0.17;
const boilerRadius = 0.085;
const boilerCentreY = frameHeight + 0.03 + boilerRadius;
const drivingWheelRadius = 0.088;
const drivingAxleZs = [-0.12, 0.08] as const;
const crankRadius = 0.03;
const stackFoot: Vec3 = [0, boilerCentreY + boilerRadius * 0.7, 0.25];
/** At this speed and above the stack puffs at its briskest. */
const fullPuffingSpeedTilesPerSecond = 4;

interface Livery {
  readonly boiler: Color;
  readonly cab: Color;
  readonly roof: Color;
}

const copperLivery: Livery = { boiler: palette.copper, cab: palette.patinaTeal, roof: palette.copperDark };
const steelLivery: Livery = { boiler: palette.steelBlue, cab: palette.seaDeep, roof: palette.ironDark };

export function createLocomotiveModel(): RailwayCarModel {
  return createEngine(copperLivery);
}

export function createSteelLocomotiveModel(): RailwayCarModel {
  return createEngine(steelLivery);
}

function createEngine(livery: Livery): RailwayCarModel {
  const engine = new ModelAssembly({ seed: 61 });
  addRunningGear(engine, livery);
  addBoilerAndDomes(engine, livery);
  const stackTop = addFlaredStack(engine);
  addCab(engine, livery);
  addFrontEnd(engine);

  const drivingWheels = drivingAxleZs.map((axleZ) => {
    const wheels = new ModelAssembly();
    addRailwayWheelPair(wheels, { radius: drivingWheelRadius, spokeCount: 8, hasCrankPin: true, crankRadius });
    const group = wheels.buildSingleMeshGroup('driving wheels', 'matte');
    group.position.set(0, drivingWheelRadius, axleZ);
    return group;
  });
  const rods = createCouplingRods();
  const smoke = new SmokePlume({
    vents: [stackTop],
    puffRadius: 0.05,
    riseHeight: 0.45,
    lifetimeSeconds: 1.8,
    colour: palette.smokeLight,
    fadeColour: palette.steamWhite,
    puffsPerVent: 10,
    trailBehindDistance: 0.7,
  });
  const [firstWheels] = drivingWheels;
  if (firstWheels === undefined) throw new Error('A locomotive needs driving wheels');

  const object = new Group();
  object.name = 'locomotive';
  object.add(engine.buildGroup('locomotive body'), ...drivingWheels, rods, smoke.mesh);
  const wheels = new RollingWheels(drivingWheels.map((part) => ({ part, radius: drivingWheelRadius })), displaySpeedTilesPerSecond);
  const model = createGameModel({
    object,
    animators: [wheels, new DriveRods(rods, firstWheels, crankRadius), smoke],
    spinUpRate: 2.5,
  });
  return {
    ...model,
    setSpeed: (tilesPerSecond) => {
      wheels.speedTilesPerSecond = tilesPerSecond;
      smoke.pace = 0.6 + 0.9 * Math.min(tilesPerSecond / fullPuffingSpeedTilesPerSecond, 1);
    },
    setLoaded: () => undefined,
  };
}

function addRunningGear(engine: ModelAssembly, livery: Livery): void {
  engine.add(placed(createBevelledBoxGeometry({ width: frameWidth, height: 0.03, depth: 0.76 }, 0.008), { at: [0, frameHeight, -0.01] }), palette.ironDark);
  for (const side of [-1, 1]) {
    // Brass splashers arch over the tops of the driving wheels.
    for (const axleZ of drivingAxleZs) {
      const splasher = createRingGeometry(drivingWheelRadius + 0.008, 0.012, 12, Math.PI);
      engine.add(placed(splasher, { at: [side * (railwayWheelGauge / 2 + 0.005), drivingWheelRadius, axleZ], turn: [0, Math.PI / 2, 0], scale: [1, 1, 1.8] }), palette.brass, 'metal');
    }
  }
  // Small leading wheels under the smokebox.
  addRailwayWheelPair(engine, { radius: 0.045, spokeCount: 6, hasCrankPin: false, crankRadius: 0, axleCentre: [0, 0.045, 0.27] });
  // Steam cylinders either side at the front.
  for (const side of [-1, 1]) {
    addBoiler(engine, { centre: [side * (railwayWheelGauge / 2 + 0.04), frameHeight + 0.0, 0.22], radius: 0.035, length: 0.11, lies: 'alongZ', colour: livery.boiler, bandCount: 1 });
  }
}

function addBoilerAndDomes(engine: ModelAssembly, livery: Livery): void {
  addBoiler(engine, { centre: [0, boilerCentreY, 0.08], radius: boilerRadius, length: 0.42, lies: 'alongZ', colour: livery.boiler, bandCount: 3 });
  engine.add(placed(createColumnGeometry(boilerRadius * 1.05, 0.06, boilerRadius * 1.05, 12), { at: [0, boilerCentreY, 0.3], turn: [Math.PI / 2, 0, 0] }), palette.ironDark);
  for (const [z, radius] of [[0.12, 0.042], [-0.02, 0.034]] as const) {
    const top = boilerCentreY + boilerRadius * 0.85;
    engine.add(placed(createColumnGeometry(radius, 0.035, radius * 0.9, 10), { at: [0, top, z] }), palette.brass, 'metal');
    engine.add(placed(createDomeGeometry(radius * 0.9, 10, 3), { at: [0, top + 0.035, z] }), palette.brassLight, 'metal');
  }
  // A whistle just ahead of the cab.
  engine.add(placed(createColumnGeometry(0.008, 0.05, 0.012, 6), { at: [0.03, boilerCentreY + boilerRadius, -0.11] }), palette.brassLight, 'metal');
  // Handrails along the boiler.
  for (const side of [-1, 1]) {
    engine.add(createRodGeometry([side * (boilerRadius + 0.012), boilerCentreY + 0.02, -0.12], [side * (boilerRadius + 0.012), boilerCentreY + 0.02, 0.3], 0.004, 4), palette.brassLight, 'metal');
  }
}

function addFlaredStack(engine: ModelAssembly): Vec3 {
  const [x, y, z] = stackFoot;
  engine.add(placed(createColumnGeometry(0.03, 0.12, 0.034, 10), { at: [x, y, z] }), palette.ironDark);
  engine.add(placed(createColumnGeometry(0.034, 0.06, 0.06, 10), { at: [x, y + 0.12, z] }), palette.ironDark);
  engine.add(placed(createColumnGeometry(0.062, 0.016, 0.062, 10), { at: [x, y + 0.18, z] }), palette.brass, 'metal');
  return [x, y + 0.2, z];
}

function addCab(engine: ModelAssembly, livery: Livery): void {
  const cabBack = -0.38;
  const cabDepth = 0.2;
  const cabWidth = 0.27;
  const cabHeight = 0.2;
  const cabCentreZ = cabBack + cabDepth / 2;
  const floor = frameHeight + 0.03;
  engine.add(placed(createBevelledBoxGeometry({ width: cabWidth, height: cabHeight, depth: cabDepth }, 0.012), { at: [0, floor, cabCentreZ] }), livery.cab);
  engine.add(placed(createBevelledBoxGeometry({ width: cabWidth + 0.01, height: 0.02, depth: cabDepth + 0.01 }, 0.005), { at: [0, floor + 0.07, cabCentreZ] }), palette.brass, 'metal');
  addGableRoof(engine, {
    centreX: 0,
    centreZ: cabCentreZ,
    eavesHeight: floor + cabHeight,
    length: cabDepth,
    span: cabWidth,
    rise: 0.035,
    overhang: 0.025,
    roofColour: livery.roof,
    gableColour: livery.cab,
    ridgeRunsFrontToBack: true,
    thickness: 0.018,
  });
  for (const side of ['left', 'right'] as const) {
    const sideX = side === 'left' ? -cabWidth / 2 : cabWidth / 2;
    addPorthole(engine, { at: [sideX, floor + 0.14, cabCentreZ], facing: side, radius: 0.03 });
  }
  for (const side of [-1, 1]) {
    addPorthole(engine, { at: [side * 0.07, floor + 0.15, cabBack + cabDepth], facing: 'front', radius: 0.026 });
  }
  // Coal bunker behind the cab.
  engine.add(placed(createBevelledBoxGeometry({ width: cabWidth - 0.03, height: 0.06, depth: 0.03 }, 0.006), { at: [0, floor, cabBack - 0.005] }), palette.ironDark);
}

function addFrontEnd(engine: ModelAssembly): void {
  const front = 0.37;
  // Headlamp on the smokebox door.
  engine.add(placed(createDiscGeometry(boilerRadius * 0.8, 0.012, 12), { at: [0, boilerCentreY, 0.33] }), palette.ironDark);
  engine.add(placed(createColumnGeometry(0.026, 0.04, 0.026, 8), { at: [0, boilerCentreY + boilerRadius + 0.0, 0.33] }), palette.brass, 'metal');
  engine.add(placed(createDiscGeometry(0.02, 0.01, 8), { at: [0, boilerCentreY + boilerRadius + 0.02, 0.357] }), palette.gaslight, 'gaslight');
  // Buffer beam with brass buffers.
  engine.add(placed(createBevelledBoxGeometry({ width: frameWidth + 0.02, height: 0.045, depth: 0.025 }, 0.006), { at: [0, frameHeight - 0.02, front - 0.01] }), palette.roofRed);
  for (const side of [-1, 1]) {
    engine.add(placed(createDiscGeometry(0.016, 0.03, 8), { at: [side * 0.09, frameHeight + 0.002, front + 0.015] }), palette.brass, 'metal');
  }
  // Cowcatcher: a raked iron wedge, its leading edge picked out in brass.
  const cowcatcher = createConvexGeometry([
    [-0.11, frameHeight - 0.02, front],
    [0.11, frameHeight - 0.02, front],
    [-0.11, 0.012, front],
    [0.11, 0.012, front],
    [0, 0.012, front + 0.075],
    [0, frameHeight - 0.03, front + 0.012],
  ]);
  engine.add(cowcatcher, palette.ironDark);
  engine.add(createRodGeometry([-0.11, 0.016, front], [0, 0.016, front + 0.075], 0.006, 4), palette.brass, 'metal');
  engine.add(createRodGeometry([0.11, 0.016, front], [0, 0.016, front + 0.075], 0.006, 4), palette.brass, 'metal');
}

function createCouplingRods(): Group {
  const rods = new ModelAssembly();
  const [rearAxle, frontAxle] = drivingAxleZs;
  for (const side of [-1, 1]) {
    const x = side * (railwayWheelGauge / 2 + 0.03);
    rods.add(placed(createBevelledBoxGeometry({ width: 0.01, height: 0.014, depth: frontAxle - rearAxle + 0.03 }, 0.003), { at: [x, -0.007, (rearAxle + frontAxle) / 2] }), palette.brassLight, 'metal');
    // The piston rod reaches forward into its cylinder.
    rods.add(createRodGeometry([x, 0, frontAxle], [x, frameHeight - drivingWheelRadius, 0.19], 0.005, 4), palette.stoneLight, 'metal');
  }
  const group = rods.buildSingleMeshGroup('coupling rods', 'metal');
  group.position.set(0, drivingWheelRadius, 0);
  return group;
}
