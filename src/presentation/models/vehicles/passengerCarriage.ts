// The passenger carriage: a teal-and-cream timber saloon on an iron
// underframe, under a copper barrel roof with brass ribs, with a row of
// gaslit windows down each side, open end balconies behind brass railings
// and a lamp on the roof. It rides on the same wheels as the goods wagon,
// which turn as fast as it rolls.
// Origin: on the rail top, at the middle of the carriage. Front: +z.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { RollingWheels } from '../animation/RollingWheels';
import { palette } from '../materials';
import { addArchedRoof } from '../parts/archedRoof';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createDiscGeometry, createDomeGeometry, createRodGeometry } from '../parts/basicSolids';
import { addGaslitWindow } from '../parts/gaslitWindow';
import { displaySpeedTilesPerSecond, type RailwayCarModel } from './railwayCar';
import { addRailwayWheelPair } from './railwayWheels';

const wheelRadius = 0.055;
const axleZs = [-0.24, 0.24] as const;
const floorHeight = 0.1;
const carriageLength = 0.76;
const saloonLength = 0.6;
const bodyWidth = 0.28;
const lowerPanelHeight = 0.07;
const upperPanelHeight = 0.11;
const windowsPerSide = 4;

export function createPassengerCarriageModel(): RailwayCarModel {
  const carriage = new ModelAssembly({ seed: 73 });
  addUnderframe(carriage);
  addSaloon(carriage);
  addBalconies(carriage);

  const wheelSets = axleZs.map((axleZ) => {
    const wheels = new ModelAssembly();
    addRailwayWheelPair(wheels, { radius: wheelRadius, spokeCount: 6, hasCrankPin: false, crankRadius: 0 });
    const group = wheels.buildSingleMeshGroup('carriage wheels', 'matte');
    group.position.set(0, wheelRadius, axleZ);
    return group;
  });

  const object = new Group();
  object.name = 'passenger carriage';
  object.add(carriage.buildGroup('carriage body'), ...wheelSets);
  const wheels = new RollingWheels(wheelSets.map((part) => ({ part, radius: wheelRadius })), displaySpeedTilesPerSecond);
  const model = createGameModel({ object, animators: [wheels], spinUpRate: 2.5 });
  return {
    ...model,
    setSpeed: (tilesPerSecond) => (wheels.speedTilesPerSecond = tilesPerSecond),
    setLoaded: () => undefined,
  };
}

function addUnderframe(carriage: ModelAssembly): void {
  carriage.add(placed(createBevelledBoxGeometry({ width: 0.24, height: 0.03, depth: carriageLength }, 0.006), { at: [0, floorHeight - 0.03, 0] }), palette.ironDark);
  carriage.add(placed(createBevelledBoxGeometry({ width: bodyWidth + 0.02, height: 0.018, depth: carriageLength }, 0.005), { at: [0, floorHeight - 0.004, 0] }), palette.timberDark);
  for (const end of [-1, 1]) {
    carriage.add(placed(createBevelledBoxGeometry({ width: bodyWidth + 0.01, height: 0.035, depth: 0.025 }, 0.006), { at: [0, floorHeight - 0.035, end * (carriageLength / 2 + 0.005)] }), palette.roofRed);
    for (const side of [-1, 1]) {
      carriage.add(placed(createDiscGeometry(0.014, 0.03, 8), { at: [side * 0.09, floorHeight - 0.017, end * (carriageLength / 2 + 0.03)] }), palette.brass, 'metal');
    }
  }
  for (const axleZ of axleZs) {
    for (const side of [-1, 1]) {
      carriage.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.04, depth: 0.05 }, 0.006), { at: [side * 0.13, wheelRadius - 0.02, axleZ] }), palette.ironDark);
    }
  }
  // A truss rod slung under the frame, as on old timber carriages.
  for (const side of [-1, 1]) {
    carriage.add(createRodGeometry([side * 0.1, floorHeight - 0.03, -0.3], [side * 0.1, floorHeight - 0.065, 0], 0.004, 4), palette.ironDark);
    carriage.add(createRodGeometry([side * 0.1, floorHeight - 0.065, 0], [side * 0.1, floorHeight - 0.03, 0.3], 0.004, 4), palette.ironDark);
  }
}

function addSaloon(carriage: ModelAssembly): void {
  const lowerTop = floorHeight + 0.015 + lowerPanelHeight;
  carriage.add(placed(createBevelledBoxGeometry({ width: bodyWidth, height: lowerPanelHeight, depth: saloonLength }, 0.008), { at: [0, floorHeight + 0.015, 0] }), palette.patinaTeal);
  carriage.add(placed(createBevelledBoxGeometry({ width: bodyWidth + 0.008, height: 0.012, depth: saloonLength + 0.008 }, 0.003), { at: [0, lowerTop - 0.006, 0] }), palette.brass, 'metal');
  carriage.add(placed(createBevelledBoxGeometry({ width: bodyWidth - 0.006, height: upperPanelHeight, depth: saloonLength - 0.006 }, 0.008), { at: [0, lowerTop, 0] }), palette.cream);
  const windowCentreHeight = lowerTop + upperPanelHeight * 0.55;
  for (const [facing, sideX] of [['left', -bodyWidth / 2 + 0.003], ['right', bodyWidth / 2 - 0.003]] as const) {
    for (let window = 0; window < windowsPerSide; window += 1) {
      const z = -saloonLength / 2 + (saloonLength * (window + 0.5)) / windowsPerSide;
      addGaslitWindow(carriage, { at: [sideX, windowCentreHeight + 0.03, z], facing, width: 0.07, height: 0.06, frameColour: palette.timberDark, hasArchedHead: true });
    }
  }
  addArchedRoof(carriage, {
    centreX: 0,
    centreZ: 0,
    springHeight: lowerTop + upperPanelHeight,
    span: bodyWidth + 0.04,
    length: carriageLength,
    roofColour: palette.copper,
    endWallColour: palette.cream,
    archHeightShare: 0.45,
    ribCount: 4,
  });
  // A brass lamp on the roof, at the front end.
  const roofTop = lowerTop + upperPanelHeight + (bodyWidth + 0.04) * 0.5 * 0.45;
  carriage.add(placed(createColumnGeometry(0.018, 0.03, 0.014, 8), { at: [0, roofTop - 0.008, 0.22] }), palette.brass, 'metal');
  carriage.add(placed(createDomeGeometry(0.016, 8, 2), { at: [0, roofTop + 0.022, 0.22] }), palette.brassLight, 'metal');
}

/** Open platforms at each end, behind brass railings, with a door into the saloon. */
function addBalconies(carriage: ModelAssembly): void {
  const railHeight = floorHeight + 0.075;
  for (const end of [-1, 1]) {
    const outerZ = end * (carriageLength / 2 - 0.006);
    carriage.add(placed(createBevelledBoxGeometry({ width: 0.06, height: 0.15, depth: 0.008 }, 0.002), { at: [0, floorHeight + 0.016, end * (saloonLength / 2 + 0.002)] }), palette.timberDark);
    for (const side of [-1, 1]) {
      const sideX = side * (bodyWidth / 2 - 0.01);
      carriage.add(createRodGeometry([sideX, floorHeight + 0.012, outerZ], [sideX, railHeight, outerZ], 0.004, 4), palette.brass, 'metal');
      carriage.add(createRodGeometry([sideX, railHeight, end * (saloonLength / 2)], [sideX, railHeight, outerZ], 0.004, 4), palette.brassLight, 'metal');
    }
    carriage.add(createRodGeometry([-(bodyWidth / 2 - 0.01), railHeight, outerZ], [bodyWidth / 2 - 0.01, railHeight, outerZ], 0.004, 4), palette.brassLight, 'metal');
  }
}
