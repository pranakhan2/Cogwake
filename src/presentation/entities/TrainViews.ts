// One train per train line: a locomotive and its wagons strung out behind it
// along the track, riding on the rails, tilting up and down slopes and
// following the rounded corners of the track. Each car rests on two bogies
// that both sit on the rails, so on a curve the car is a chord of the arc,
// as a real one is, and its ends never swing far off the track. Positions are
// blended between simulation ticks so the train glides smoothly.

import { Group, Vector3 } from 'three';
import type { GameState, TrainLine } from '../../simulation';
import { createLocomotiveModel, createWagonModel, type GameModel } from '../models';
import { yawFacing } from './MotionSmoother';
import { RailwayRoute } from './RailwayRoute';
import type { PathPoint } from './routePath';
import { DistanceBlender } from './tickBlending';
import { railTopAboveBed } from './trackGeometry';
import { terminusRunOnTiles } from './TrackLayer';
import { disposeAll, markSelectable, synchroniseViews, type EntityView } from './viewSynchronisation';

const wagonsPerTrain = 2;
/** Distance between the centres of neighbouring cars, along the rails. */
const carSpacingTiles = 0.86;
/** Distance from a car's centre to each of its bogies, along the rails. */
const bogieOffsetTiles = 0.28;
/** A car whose place jumps further than this (the train turning round at an end stop) glides there along the rails. */
const jumpThresholdTiles = 0.45;
/** How fast a jump's leftover distance, or a turn-round's leftover angle, fades away, per second. */
const settleRate = 6;

interface Car {
  readonly model: GameModel;
  /** Where along the rails the car was meant to be last frame, and how far behind that it is still gliding. */
  lastTargetArcDistance: number | null;
  glideOffsetTiles: number;
  /** Left over from a turn round at an end stop; eased back to zero so the car swings rather than snaps. */
  turnRoundYaw: number;
}

interface TrainView extends EntityView {
  readonly cars: readonly Car[];
  readonly distance: DistanceBlender;
  route: RailwayRoute;
  /** +1 when the cars trail towards the start of the route; kept while the train stands at a stop. */
  drawnTravelSign: number;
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
        view.route = railwayRouteOf(state, line);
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
    const cars = [createLocomotiveModel(), ...Array.from({ length: wagonsPerTrain }, createWagonModel)].map((model): Car => {
      object.add(model.object);
      return { model, lastTargetArcDistance: null, glideOffsetTiles: 0, turnRoundYaw: 0 };
    });
    markSelectable(object, { kind: 'train', trainLineId: line.id });
    return {
      object,
      cars,
      distance: new DistanceBlender(),
      route: railwayRouteOf(state, line),
      drawnTravelSign: 1,
      dispose: () => cars.forEach((car) => car.model.dispose()),
    };
  }

  private placeCars(state: GameState, line: TrainLine, view: TrainView, tickProgress: number, deltaSeconds: number): void {
    const train = line.train;
    const isMoving = train.stoppedAt === null;
    const headTileDistance = view.distance.blend(train.distanceAlongRouteTiles, state.tick, tickProgress);
    const headArcDistance = view.route.arcDistanceAt(headTileDistance);
    // At an end stop the simulation turns the train round as it arrives; the cars stay as they came in until it leaves.
    const previousSign = view.drawnTravelSign;
    if (isMoving) {
      view.drawnTravelSign = train.travelDirection === 'towardsLastStop' ? 1 : -1;
    }
    const hasTurnedRound = view.drawnTravelSign !== previousSign;
    const sign = view.drawnTravelSign;
    const lowestArcDistance = -terminusRunOnTiles;
    const highestArcDistance = view.route.arcLengthTiles + terminusRunOnTiles;
    view.cars.forEach((car, carIndex) => {
      const target = clamp(headArcDistance - sign * carIndex * carSpacingTiles, lowestArcDistance, highestArcDistance);
      const arcDistance = this.glideAlongRails(car, target, deltaSeconds);
      if (hasTurnedRound) {
        car.turnRoundYaw += Math.PI;
      }
      car.turnRoundYaw *= Math.exp(-settleRate * deltaSeconds);
      this.placeCarOnBogies(car, view.route, arcDistance, sign);
      car.model.advanceAnimation(deltaSeconds, isMoving);
    });
  }

  /** The distance along the rails to draw a car at: its target, unless it is still gliding after a jump. */
  private glideAlongRails(car: Car, targetArcDistance: number, deltaSeconds: number): number {
    if (car.lastTargetArcDistance !== null && Math.abs(targetArcDistance - car.lastTargetArcDistance) > jumpThresholdTiles) {
      car.glideOffsetTiles += car.lastTargetArcDistance - targetArcDistance;
    }
    car.lastTargetArcDistance = targetArcDistance;
    car.glideOffsetTiles *= Math.exp(-settleRate * deltaSeconds);
    return targetArcDistance + car.glideOffsetTiles;
  }

  private placeCarOnBogies(car: Car, route: RailwayRoute, arcDistance: number, sign: number): void {
    const front = route.pointAtArcDistance(arcDistance + sign * bogieOffsetTiles);
    const back = route.pointAtArcDistance(arcDistance - sign * bogieOffsetTiles);
    const frontHeight = this.railHeightAt(front);
    const backHeight = this.railHeightAt(back);
    const alongX = front.x - back.x;
    const alongZ = front.z - back.z;
    const wheelbase = Math.hypot(alongX, alongZ) || bogieOffsetTiles * 2;
    car.model.object.position.copy(new Vector3((front.x + back.x) / 2, (frontHeight + backHeight) / 2, (front.z + back.z) / 2));
    const yaw = yawFacing(alongX, alongZ) + car.turnRoundYaw;
    car.model.object.rotation.set(-Math.atan2(frontHeight - backHeight, wheelbase), yaw, 0, 'YXZ');
  }

  private railHeightAt(point: PathPoint): number {
    return this.trackBedHeightAt(point.x, point.z) + railTopAboveBed;
  }
}

function railwayRouteOf(state: GameState, line: TrainLine): RailwayRoute {
  return new RailwayRoute(line.trackSegmentIds.map((segmentId) => state.trackSegments[segmentId]?.tiles ?? []));
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(Math.max(value, lowest), highest);
}
