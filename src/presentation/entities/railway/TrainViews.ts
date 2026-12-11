// Every train on every island's railway: a locomotive and its goods wagons
// and passenger carriages, placed where the railway rules say each car is
// (trainCarPlacements' spacing, the curves of the track, the height of the
// rails). Each car rests on two bogies that both sit on the rails, so on a
// curve it is a chord of the arc and on a gradient it pitches with the
// slope. The odometer is blended between ticks so trains glide, and the
// wheels and smoke follow the train's real speed, which drops on a climb.

import { Group } from 'three';
import type { Selection } from '../../../session/InteractionState';
import type { RailwaySettings } from '../../../game-data/railway';
import { describeLayout, placementBehindFront, type Railway, type RailwayLayout, type Train } from '../../../simulation/railway';
import { createLocomotiveModel, createPassengerCarriageModel, createWagonModel, type RailwayCarModel } from '../../models';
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
  readonly cars: readonly RailwayCarModel[];
  readonly odometer: DistanceBlender;
  lastBlendedOdometer: number | null;
  shownSpeed: number;
}

/** The selection a tap on a train makes. The session still names it by line; a train is its own line now. */
export function trainSelection(train: Train): Selection {
  return { kind: 'train', trainLineId: train.id };
}

export class TrainViews {
  readonly object = new Group();
  private readonly views = new Map<string, TrainView>();
  private layouts = new Map<Railway, RailwayLayout>();

  constructor() {
    this.object.name = 'trains';
  }

  /** Adds and removes trains to match the railways; call when the railways change. */
  synchronise(railways: readonly Railway[]): void {
    const trainsById: Record<string, Train> = {};
    for (const railway of railways) {
      Object.assign(trainsById, railway.trains);
    }
    synchroniseViews(this.views, trainsById, (train) => createView(train), this.object);
    this.layouts = new Map(railways.map((railway) => [railway, describeLayout(railway)]));
  }

  update(railways: readonly Railway[], settings: RailwaySettings, tick: number, tickProgress: number, deltaSeconds: number): void {
    for (const railway of railways) {
      const layout = this.layouts.get(railway) ?? describeLayout(railway);
      for (const train of Object.values(railway.trains)) {
        const view = this.views.get(train.id);
        if (view !== undefined) {
          placeTrain(view, layout, train, settings, tick, tickProgress, deltaSeconds);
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

function createView(train: Train): TrainView {
  const object = new Group();
  object.name = `train ${train.id}`;
  const cars: RailwayCarModel[] = [createLocomotiveModel(), ...train.wagons.map((wagon) => (wagon === 'passengerCarriage' ? createPassengerCarriageModel() : createWagonModel()))];
  for (const car of cars) {
    markSelectable(car.object, trainSelection(train));
    car.object.traverse((part) => (part.castShadow = true));
    object.add(car.object);
  }
  return {
    object,
    cars,
    odometer: new DistanceBlender(),
    lastBlendedOdometer: null,
    shownSpeed: 0,
    dispose: () => cars.forEach((car) => car.dispose()),
  };
}

function placeTrain(view: TrainView, layout: RailwayLayout, train: Train, settings: RailwaySettings, tick: number, tickProgress: number, deltaSeconds: number): void {
  const blended = view.odometer.blend(train.odometerTiles, tick, tickProgress);
  const tilesBack = Math.max(train.odometerTiles - blended, 0);
  followSpeed(view, blended, deltaSeconds);
  const spacing = settings.trains.carSpacingTiles;
  const carCount = view.cars.length;
  // Cars are listed locomotive first; along the track the locomotive is last once it pushes.
  view.cars.forEach((car, index) => {
    const positionFromFront = train.locomotiveAtFront ? index : carCount - 1 - index;
    const centreBehindFront = tilesBack + (positionFromFront + 0.5) * spacing;
    placeCar(car, layout, train, centreBehindFront);
    car.setSpeed(view.shownSpeed);
    car.setLoaded(train.cargo.some((load) => load.amount > 0));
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

/**
 * Sets a car on its two bogies. A car never turns round: after the train
 * reverses at the end of the line, every car runs the other way facing as
 * it did, so the locomotive pushes chimney-last rather than spinning.
 */
function placeCar(car: RailwayCarModel, layout: RailwayLayout, train: Train, centreBehindFront: number): void {
  const front = placementBehindFront(layout, train, Math.max(centreBehindFront - bogieOffsetTiles, 0));
  const rear = placementBehindFront(layout, train, centreBehindFront + bogieOffsetTiles);
  const frontHeight = heightOfLevel(front.heightLevel);
  const rearHeight = heightOfLevel(rear.heightLevel);
  const alongX = front.position.column - rear.position.column;
  const alongZ = front.position.row - rear.position.row;
  const chord = Math.hypot(alongX, alongZ);
  const facesTravel = train.locomotiveAtFront;
  const yaw = chord > 1e-4 ? yawFacing(alongX, alongZ) : yawFacing(front.heading.column, front.heading.row);
  const object = car.object;
  object.position.set((front.position.column + rear.position.column) / 2, (frontHeight + rearHeight) / 2 + railTopAboveFormation, (front.position.row + rear.position.row) / 2);
  object.rotation.order = 'YXZ';
  object.rotation.y = facesTravel ? yaw : yaw + Math.PI;
  const pitch = chord > 1e-4 ? Math.atan2(frontHeight - rearHeight, chord) : 0;
  object.rotation.x = facesTravel ? -pitch : pitch;
}
