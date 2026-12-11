// One train per train line: a locomotive and its wagons strung out behind it
// along the track, riding on the rails, tilting up and down slopes and
// following the rounded corners of the track. Positions are blended between
// simulation ticks so the train glides smoothly.

import { Group, Vector3 } from 'three';
import type { GameState, TrainLine } from '../../simulation';
import { trainRouteTiles } from '../../simulation';
import { createLocomotiveModel, createWagonModel, type GameModel } from '../models';
import { MotionSmoother, yawFacing } from './MotionSmoother';
import { pathLengthTiles, pointAlongPath } from './routePath';
import { DistanceBlender } from './tickBlending';
import { railTopAboveBed } from './trackGeometry';
import { disposeAll, markSelectable, synchroniseViews, type EntityView } from './viewSynchronisation';

const wagonsPerTrain = 2;
/** Distance between the centres of neighbouring cars, in tiles along the track. */
const carSpacingTiles = 0.86;
/** Half a car's length: where its bogies sit, for tilting it along slopes. */
const bogieOffsetTiles = 0.3;

interface Car {
  readonly model: GameModel;
  readonly smoother: MotionSmoother;
}

interface TrainView extends EntityView {
  readonly cars: readonly Car[];
  readonly distance: DistanceBlender;
  routeTiles: ReturnType<typeof trainRouteTiles>;
}

export class TrainViews {
  readonly object = new Group();
  private readonly views = new Map<string, TrainView>();

  constructor(private readonly trackBedHeightAt: (x: number, z: number) => number) {
    this.object.name = 'trains';
  }

  /** Call when lines change: adds and removes trains, and re-reads every route. */
  synchronise(state: GameState): void {
    synchroniseViews(this.views, state.trainLines, (line) => this.createView(state, line), this.object);
    for (const [lineId, view] of this.views) {
      const line = state.trainLines[lineId];
      if (line !== undefined) {
        view.routeTiles = trainRouteTiles(state, line);
      }
    }
  }

  update(state: GameState, tickProgress: number, deltaSeconds: number): void {
    for (const [lineId, view] of this.views) {
      const line = state.trainLines[lineId];
      if (line !== undefined) {
        this.placeCars(state, line, view, tickProgress, deltaSeconds);
      }
    }
  }

  dispose(): void {
    disposeAll(this.views, this.object);
  }

  private createView(state: GameState, line: TrainLine): TrainView {
    const object = new Group();
    object.name = `train ${line.id}`;
    const cars = [createLocomotiveModel(), ...Array.from({ length: wagonsPerTrain }, createWagonModel)].map((model) => {
      object.add(model.object);
      return { model, smoother: new MotionSmoother() };
    });
    markSelectable(object, { kind: 'train', trainLineId: line.id });
    return {
      object,
      cars,
      distance: new DistanceBlender(),
      routeTiles: trainRouteTiles(state, line),
      dispose: () => cars.forEach((car) => car.model.dispose()),
    };
  }

  private placeCars(state: GameState, line: TrainLine, view: TrainView, tickProgress: number, deltaSeconds: number): void {
    const train = line.train;
    const routeLength = pathLengthTiles(view.routeTiles);
    const headDistance = view.distance.blend(train.distanceAlongRouteTiles, state.tick, tickProgress);
    // +1 when the train runs towards the last stop, the way distances grow.
    const travelSign = train.travelDirection === 'towardsLastStop' ? 1 : -1;
    const isMoving = train.stoppedAt === null;
    view.cars.forEach((car, carIndex) => {
      const carDistance = clamp(headDistance - travelSign * carIndex * carSpacingTiles, 0, routeLength);
      const point = pointAlongPath(view.routeTiles, carDistance);
      const ahead = pointAlongPath(view.routeTiles, carDistance + travelSign * bogieOffsetTiles);
      const behind = pointAlongPath(view.routeTiles, carDistance - travelSign * bogieOffsetTiles);
      const railHeight = (x: number, z: number) => this.trackBedHeightAt(x, z) + railTopAboveBed;
      const target = new Vector3(point.x, railHeight(point.x, point.z), point.z);
      car.model.object.position.copy(car.smoother.smoothPosition(target, deltaSeconds));
      const climb = railHeight(ahead.x, ahead.z) - railHeight(behind.x, behind.z);
      const yaw = car.smoother.smoothYaw(yawFacing(point.headingX * travelSign, point.headingZ * travelSign), deltaSeconds);
      car.model.object.rotation.set(-Math.atan2(climb, bogieOffsetTiles * 2), yaw, 0, 'YXZ');
      car.model.advanceAnimation(deltaSeconds, isMoving);
    });
  }
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(Math.max(value, lowest), highest);
}
