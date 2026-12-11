// The goods wagon: an open timber wagon with iron strapping and brass
// corner plates, loaded with crates, sacks and a barrel under a cream
// tarpaulin while the train carries goods. Its wheels turn as fast as it rolls.
// Origin: on the rail top, at the middle of the wagon. Front: +z.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { RollingWheels } from '../animation/RollingWheels';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createDiscGeometry, createRingGeometry } from '../parts/basicSolids';
import { addBarrel, addCrate, addSack } from '../parts/cargo';
import { createLumpyBallGeometry } from '../parts/lumpyBall';
import { displaySpeedTilesPerSecond, type RailwayCarModel } from './railwayCar';
import { addRailwayWheelPair } from './railwayWheels';

const wheelRadius = 0.055;
const axleZs = [-0.24, 0.24] as const;
const floorHeight = 0.1;
const bodyLength = 0.72;
const bodyWidth = 0.3;
const sideHeight = 0.1;

export function createWagonModel(): RailwayCarModel {
  const wagon = new ModelAssembly({ seed: 67 });
  addChassis(wagon);
  addPlankBody(wagon);
  const load = new ModelAssembly({ seed: 69 });
  addLoad(load);

  const wheelSets = axleZs.map((axleZ) => {
    const wheels = new ModelAssembly();
    addRailwayWheelPair(wheels, { radius: wheelRadius, spokeCount: 6, hasCrankPin: false, crankRadius: 0 });
    const group = wheels.buildSingleMeshGroup('wagon wheels', 'matte');
    group.position.set(0, wheelRadius, axleZ);
    return group;
  });

  const object = new Group();
  object.name = 'wagon';
  const loadGroup = load.buildGroup('wagon load');
  object.add(wagon.buildGroup('wagon body'), loadGroup, ...wheelSets);
  const wheels = new RollingWheels(wheelSets.map((part) => ({ part, radius: wheelRadius })), displaySpeedTilesPerSecond);
  const model = createGameModel({ object, animators: [wheels], spinUpRate: 2.5 });
  return {
    ...model,
    setSpeed: (tilesPerSecond) => (wheels.speedTilesPerSecond = tilesPerSecond),
    setLoaded: (isLoaded) => (loadGroup.visible = isLoaded),
  };
}

function addChassis(wagon: ModelAssembly): void {
  wagon.add(placed(createBevelledBoxGeometry({ width: 0.24, height: 0.03, depth: bodyLength + 0.04 }, 0.006), { at: [0, floorHeight - 0.03, 0] }), palette.ironDark);
  for (const end of [-1, 1]) {
    wagon.add(placed(createBevelledBoxGeometry({ width: bodyWidth + 0.01, height: 0.035, depth: 0.025 }, 0.006), { at: [0, floorHeight - 0.035, end * (bodyLength / 2 + 0.02)] }), palette.roofRed);
    for (const side of [-1, 1]) {
      wagon.add(placed(createDiscGeometry(0.014, 0.03, 8), { at: [side * 0.09, floorHeight - 0.017, end * (bodyLength / 2 + 0.045)] }), palette.brass, 'metal');
    }
  }
  // Axle boxes on the outside of the wheels.
  for (const axleZ of axleZs) {
    for (const side of [-1, 1]) {
      wagon.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.04, depth: 0.05 }, 0.006), { at: [side * 0.13, wheelRadius - 0.02, axleZ] }), palette.ironDark);
    }
  }
}

function addPlankBody(wagon: ModelAssembly): void {
  wagon.add(placed(createBevelledBoxGeometry({ width: bodyWidth, height: 0.02, depth: bodyLength }, 0.006), { at: [0, floorHeight, 0] }), palette.timberDark);
  const plankCount = 3;
  for (let plank = 0; plank < plankCount; plank += 1) {
    const height = floorHeight + 0.02 + plank * (sideHeight / plankCount);
    const colour = plank % 2 === 0 ? palette.timber : palette.timberLight;
    for (const side of [-1, 1]) {
      wagon.add(placed(createBevelledBoxGeometry({ width: 0.018, height: sideHeight / plankCount - 0.003, depth: bodyLength }, 0.004), { at: [side * (bodyWidth / 2 - 0.009), height, 0] }), colour);
    }
    for (const end of [-1, 1]) {
      wagon.add(placed(createBevelledBoxGeometry({ width: bodyWidth, height: sideHeight / plankCount - 0.003, depth: 0.018 }, 0.004), { at: [0, height, end * (bodyLength / 2 - 0.009)] }), colour);
    }
  }
  // Iron straps down the sides and brass plates on the corners.
  for (const side of [-1, 1]) {
    for (const along of [-0.2, 0, 0.2]) {
      wagon.add(placed(createBevelledBoxGeometry({ width: 0.006, height: sideHeight + 0.01, depth: 0.018 }, 0.002), { at: [side * (bodyWidth / 2 + 0.002), floorHeight + 0.015, along] }), palette.ironDark);
    }
    for (const end of [-1, 1]) {
      wagon.add(placed(createBevelledBoxGeometry({ width: 0.026, height: sideHeight + 0.025, depth: 0.026 }, 0.005), { at: [side * (bodyWidth / 2 - 0.008), floorHeight + 0.01, end * (bodyLength / 2 - 0.008)] }), palette.brass, 'metal');
    }
  }
}

function addLoad(wagon: ModelAssembly): void {
  const loadFloor = floorHeight + 0.02;
  addCrate(wagon, [-0.06, loadFloor, 0.22], 0.11, 0.1);
  addCrate(wagon, [0.07, loadFloor, 0.2], 0.1, -0.15, palette.timber);
  addCrate(wagon, [0.0, loadFloor + 0.105, 0.21], 0.08, 0.5);
  addBarrel(wagon, [0.07, loadFloor, 0.05], 0.11);
  addSack(wagon, [-0.07, loadFloor, 0.05], 0.08, 0.3);
  // A tarpaulin roped over the rear half of the load.
  const tarpaulin = createLumpyBallGeometry({ radius: 1, lumpiness: 0.1, seed: 71, detail: 1 });
  tarpaulin.scale(0.13, 0.07, 0.17);
  wagon.add(placed(tarpaulin, { at: [0, loadFloor + 0.01, -0.16] }), palette.sand);
  for (const along of [-0.22, -0.1]) {
    wagon.add(placed(createRingGeometry(0.11, 0.006, 12, Math.PI), { at: [0, loadFloor + 0.005, along], scale: [1.15, 0.72, 1] }), palette.timberDark);
  }
}
