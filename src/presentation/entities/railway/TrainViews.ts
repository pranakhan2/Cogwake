// Every train on every island's railway: a locomotive and its goods wagons
// and passenger carriages, placed where the railway rules say each car is
// (loopTrainCarPlacements' spacing, the curves of the track, the height of
// the rails). Each car rests on two bogies that both sit on the rails, so on a
// curve it is a chord of the arc and on a gradient it pitches with the
// slope. The odometer is blended between ticks so trains glide, and the
// wheels and smoke follow the train's real speed, which drops on a climb.

import { Group } from 'three';
import type { Selection } from '../../../session/InteractionState';
import type { LoopRailwaySettings } from '../../../game-data/loopRailway';
import { loopTrainPointBehindFront, type LoopRailway, type LoopTrain } from '../../../simulation/loopRailway';
import { createLocomotiveModel, createPassengerCarriageModel, createSteelLocomotiveModel, createWagonModel, type RailwayCarModel } from '../../models';
import { yawFacing } from '../MotionSmoother';
import { DistanceBlender } from '../tickBlending';
import { disposeAll, markSelectable, synchroniseViews, type EntityView } from '../viewSynchronisation';
import { heightOfLevel } from '../../world/levelHeights';
import { railTopAboveFormation } from './trackDimensions';

/** Distance from a car's centre to each of its bogies, along the rails. */
const bogieOffsetTiles = 0.28;
/** How quickly the shown speed follows the measured one, per second; it hides the steps between ticks. */
const speedSmoothingRate = 4;

interface TrainView extends EntityView {
  /** What the train was made up of when it was drawn (makeUpKeyOf); a refitted train is drawn afresh. */
  readonly makeUpKey: string;
  readonly cars: readonly RailwayCarModel[];
  readonly odometer: DistanceBlender;
  lastBlendedOdometer: number | null;
  shownSpeed: number;
}

/** The selection a tap on a train makes. */
export function trainSelection(train: LoopTrain): Selection {
  return { kind: 'train', trainId: train.id };
}

export class TrainViews {
  readonly object = new Group();
  private readonly views = new Map<string, TrainView>();

  constructor() {
    this.object.name = 'trains';
  }

  /** Adds, removes and redraws trains to match the railways; call when the railways or a train's make-up change. */
  synchronise(railways: readonly LoopRailway[]): void {
    const trainsById: Record<string, LoopTrain> = {};
    for (const railway of railways) {
      Object.assign(trainsById, railway.trains);
    }
    for (const [trainId, view] of this.views) {
      const train = trainsById[trainId];
      if (train !== undefined && makeUpKeyOf(train) !== view.makeUpKey) {
        this.object.remove(view.object);
        view.dispose();
        this.views.delete(trainId);
      }
    }
    synchroniseViews(this.views, trainsById, (train) => createView(train), this.object);
  }

  update(railways: readonly LoopRailway[], settings: LoopRailwaySettings, tick: number, tickProgress: number, deltaSeconds: number): void {
    for (const railway of railways) {
      for (const train of Object.values(railway.trains)) {
        const view = this.views.get(train.id);
        if (view !== undefined) {
          placeTrain(view, railway, train, settings, tick, tickProgress, deltaSeconds);
        }
      }
    }
  }

  /** The locomotive of a train, for the selection ring. */
  locomotiveOf(trainId: string): Group | null {
    const view = this.views.get(trainId);
    const locomotive = view?.cars[0]?.object;
    return locomotive instanceof Group ? locomotive : null;
  }

  dispose(): void {
    disposeAll(this.views, this.object);
  }
}

/** The train's engine and wagons, as one string that changes when it is refitted. */
export function makeUpKeyOf(train: LoopTrain): string {
  return [train.hasSteelLocomotive === true ? 'steelLocomotive' : 'locomotive', ...train.wagons].join(',');
}

function createView(train: LoopTrain): TrainView {
  const object = new Group();
  object.name = `train ${train.id}`;
  const locomotive = train.hasSteelLocomotive === true ? createSteelLocomotiveModel() : createLocomotiveModel();
  const cars: RailwayCarModel[] = [locomotive, ...train.wagons.map((wagon) => (wagon === 'passengerCarriage' ? createPassengerCarriageModel() : createWagonModel()))];
  for (const car of cars) {
    markSelectable(car.object, trainSelection(train));
    car.object.traverse((part) => (part.castShadow = true));
    object.add(car.object);
  }
  return {
    object,
    makeUpKey: makeUpKeyOf(train),
    cars,
    odometer: new DistanceBlender(),
    lastBlendedOdometer: null,
    shownSpeed: 0,
    dispose: () => cars.forEach((car) => car.dispose()),
  };
}

function placeTrain(view: TrainView, railway: LoopRailway, train: LoopTrain, settings: LoopRailwaySettings, tick: number, tickProgress: number, deltaSeconds: number): void {
  const blended = view.odometer.blend(train.odometerTiles, tick, tickProgress);
  const tilesBack = Math.max(train.odometerTiles - blended, 0);
  followSpeed(view, blended, deltaSeconds);
  const spacing = settings.track.trains.carSpacingTiles;
  const isLoaded = train.goods.some((load) => load.amount > 0);
  // Cars are listed locomotive first, and the locomotive always leads.
  view.cars.forEach((car, index) => {
    const centreBehindFront = tilesBack + (index + 0.5) * spacing;
    placeCar(car, railway, train, centreBehindFront);
    car.setSpeed(view.shownSpeed);
    car.setLoaded(isLoaded);
    car.advanceAnimation(deltaSeconds, view.shownSpeed > 0.05 || index === 0);
  });
}

/** The train's speed from how far its blended odometer moved this frame, smoothed over a few frames. */
function followSpeed(view: TrainView, blendedOdometer: number, deltaSeconds: number): void {
  if (view.lastBlendedOdometer !== null && deltaSeconds > 0) {
    const measured = Math.abs(blendedOdometer - view.lastBlendedOdometer) / deltaSeconds;
    view.shownSpeed += (measured - view.shownSpeed) * Math.min(speedSmoothingRate * deltaSeconds, 1);
  }
  view.lastBlendedOdometer = blendedOdometer;
}

/** Sets a car on its two bogies, facing the way the train runs. */
function placeCar(car: RailwayCarModel, railway: LoopRailway, train: LoopTrain, centreBehindFront: number): void {
  const front = loopTrainPointBehindFront(railway, train, Math.max(centreBehindFront - bogieOffsetTiles, 0));
  const rear = loopTrainPointBehindFront(railway, train, centreBehindFront + bogieOffsetTiles);
  const frontHeight = heightOfLevel(front.heightLevel);
  const rearHeight = heightOfLevel(rear.heightLevel);
  const alongX = front.position.column - rear.position.column;
  const alongZ = front.position.row - rear.position.row;
  const chord = Math.hypot(alongX, alongZ);
  const yaw = chord > 1e-4 ? yawFacing(alongX, alongZ) : yawFacing(front.heading.column, front.heading.row);
  const object = car.object;
  object.position.set((front.position.column + rear.position.column) / 2, (frontHeight + rearHeight) / 2 + railTopAboveFormation, (front.position.row + rear.position.row) / 2);
  object.rotation.order = 'YXZ';
  object.rotation.y = yaw;
  const pitch = chord > 1e-4 ? Math.atan2(frontHeight - rearHeight, chord) : 0;
  object.rotation.x = -pitch;
}
