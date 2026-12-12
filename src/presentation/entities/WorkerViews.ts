// One little figure per worker, walking the paths between home, work and
// stations. Workers inside their cottage or workplace, and those riding a
// train, are out of sight and hidden; those waiting for a train gather in a
// loose huddle on the platform instead of all standing on one spot.
//
// Figures are drawn true to scale beside the buildings. They stay easy to
// spot through bright coats, a soft patch of shade at their feet and, once
// the camera is far out, a small dot floating over each of them. They ease
// into and out of motion, turn smoothly, and stride at the pace they are
// really covering the ground. Builders at work on a construction site
// stand round it hammering, carry planks or climb its scaffolding (see
// ConstructionCrews); those on track, road and station works hammer beside
// the stretch being laid (see WorksCrews).

import { Group, Vector3 } from 'three';
import type { BuildingId, GameState, Worker } from '../../simulation';
import { createWorkerModel, type WorkerModel } from '../models';
import { hashToFraction } from '../world/seededNoise';
import { ConstructionCrews } from './construction/ConstructionCrews';
import type { ConstructionSite } from './construction/ConstructionSite';
import { createBuilderStation } from './construction/builderStations';
import { WorksCrews } from './construction/WorksCrews';
import { ContactShadows } from './ContactShadows';
import { LocatorDots, locatorDotHeightTiles } from './LocatorDots';
import { MotionSmoother, yawFacing } from './MotionSmoother';
import { SmoothFollow } from './SmoothFollow';
import { blendPositions } from './tickBlending';
import { disposeAll, markSelectable, synchroniseViews, type EntityView } from './viewSynchronisation';

/** Waiting workers stand in a ring this far from the station tile's centre. */
const platformHuddleRadiusTiles = 0.3;
/** Slower than this a figure is standing, so it keeps the heading it has. */
const slowestTurningSpeedTilesPerSecond = 0.04;
/** Roughly how long a figure takes to come to a halt, or to get going. */
const settleSeconds = 0.18;
const contactShadowRadiusTiles = 0.055;
const startingCrowdCapacity = 64;

interface WorkerView extends EntityView {
  readonly model: WorkerModel;
  readonly follower: SmoothFollow;
  readonly turning: MotionSmoother;
  /** Where around the platform this worker likes to wait, in radians. */
  readonly huddleAngle: number;
  facingYaw: number;
}

export class WorkerViews {
  readonly object = new Group();
  /** Shade and far-away dots: drawn for all workers at once, not part of any one worker. */
  readonly crowdMarkers = new Group();
  private readonly views = new Map<string, WorkerView>();
  private readonly contactShadows = new ContactShadows(startingCrowdCapacity);
  private readonly locatorDots = new LocatorDots(startingCrowdCapacity);
  private readonly crews: ConstructionCrews;
  private readonly worksCrews: WorksCrews;
  private readonly worksStation = createBuilderStation();
  private readonly builderTarget = new Vector3();

  constructor(
    private readonly groundHeightAt: (x: number, z: number) => number,
    constructionSiteOf: (buildingId: BuildingId) => ConstructionSite | null,
  ) {
    this.object.name = 'workers';
    this.crowdMarkers.name = 'worker markers';
    this.crews = new ConstructionCrews(constructionSiteOf, groundHeightAt);
    this.worksCrews = new WorksCrews(groundHeightAt);
    this.crowdMarkers.add(this.contactShadows.object, this.locatorDots.points, this.crews.object);
  }

  synchronise(state: GameState): void {
    synchroniseViews(this.views, state.workers, (worker) => this.createView(worker), this.object);
    this.contactShadows.ensureCapacity(this.views.size);
    this.locatorDots.ensureCapacity(this.views.size);
  }

  /** Far-away dots fade in as the camera pulls back. */
  setCameraDistance(distanceTiles: number): void {
    this.locatorDots.setCameraDistance(distanceTiles);
  }

  update(state: GameState, tickProgress: number, deltaSeconds: number): void {
    this.contactShadows.clear();
    this.locatorDots.clear();
    this.crews.beginFrame(state, deltaSeconds);
    this.worksCrews.beginFrame(state);
    for (const [workerId, view] of this.views) {
      const worker = state.workers[workerId];
      if (worker !== undefined) {
        this.placeWorker(worker, view, tickProgress, deltaSeconds);
      }
    }
    this.contactShadows.finish();
    this.locatorDots.finish();
    this.crews.endFrame(deltaSeconds);
  }

  dispose(): void {
    disposeAll(this.views, this.object);
    this.contactShadows.dispose();
    this.locatorDots.dispose();
    this.crews.dispose();
  }

  private createView(worker: Worker): WorkerView {
    const model = createWorkerModel();
    model.object.name = `worker ${worker.id}`;
    markSelectable(model.object, { kind: 'worker', workerId: worker.id });
    const fullTurn = Math.PI * 2;
    const huddleAngle = hashToFraction(0, numberInId(worker.id)) * fullTurn;
    return {
      object: model.object,
      model,
      follower: new SmoothFollow(settleSeconds),
      turning: new MotionSmoother(),
      huddleAngle,
      facingYaw: 0,
      dispose: () => model.dispose(),
    };
  }

  private placeWorker(worker: Worker, view: WorkerView, tickProgress: number, deltaSeconds: number): void {
    const activity = worker.activity.kind;
    const siteStation = this.crews.stationOf(worker, this.builderTarget);
    const worksStation = siteStation === null ? this.worksCrews.stationOf(worker, this.builderTarget, this.worksStation) : null;
    const builderStation = siteStation ?? worksStation;
    const isVisible = builderStation !== null || activity === 'walking' || activity === 'waitingForTrain' || activity === 'idle';
    const wasVisible = view.model.object.visible;
    view.model.object.visible = isVisible;
    if (!isVisible) {
      return;
    }
    const target = builderStation !== null ? this.builderTarget : this.targetPosition(worker, view, tickProgress);
    if (!wasVisible) {
      // Stepping out of a door: start there, standing, rather than walking in from where the figure was last seen.
      view.follower.jumpTo(target);
    }
    const position = view.follower.follow(target, deltaSeconds);
    const groundSpeed = view.follower.groundSpeed;
    if (worksStation !== null) {
      view.facingYaw = yawFacing(worksStation.facingX, worksStation.facingZ);
    } else if (builderStation !== null && !builderStation.facesWalkingDirection) {
      view.facingYaw = this.crews.standingYawOf(worker, builderStation);
    } else if (activity === 'waitingForTrain' && groundSpeed < slowestTurningSpeedTilesPerSecond) {
      // Waiting workers look towards the middle of the platform, where the train will stop.
      view.facingYaw = yawFacing(-Math.cos(view.huddleAngle), -Math.sin(view.huddleAngle));
    } else if (groundSpeed > slowestTurningSpeedTilesPerSecond) {
      view.facingYaw = yawFacing(view.follower.velocity.x, view.follower.velocity.z);
    }
    view.model.object.position.copy(position);
    view.model.object.rotation.y = view.turning.smoothYaw(view.facingYaw, deltaSeconds);
    view.model.setGroundSpeed(groundSpeed);
    view.model.setArmWork(builderStation?.armWork ?? 'none');
    view.model.advanceAnimation(deltaSeconds, activity === 'walking');
    if (builderStation !== null) {
      this.crews.showTools(worker, view.model, builderStation);
    }
    this.contactShadows.add(position.x, position.y, position.z, contactShadowRadiusTiles);
    this.locatorDots.add(position.x, position.y + locatorDotHeightTiles, position.z, view.model.coatColour);
  }

  private targetPosition(worker: Worker, view: WorkerView, tickProgress: number): Vector3 {
    const position = blendPositions(worker.previousPosition, worker.position, tickProgress);
    let x = position.column;
    let z = position.row;
    if (worker.activity.kind === 'waitingForTrain') {
      x += Math.cos(view.huddleAngle) * platformHuddleRadiusTiles;
      z += Math.sin(view.huddleAngle) * platformHuddleRadiusTiles;
    }
    return new Vector3(x, Math.max(this.groundHeightAt(x, z), 0), z);
  }
}

/** The number in an id such as "worker-12", to vary each worker's spot on the platform. */
function numberInId(id: string): number {
  const digits = /\d+/.exec(id);
  return digits === null ? 0 : Number(digits[0]);
}
