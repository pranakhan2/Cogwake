// One little figure per worker, walking the paths between home, work and
// stations. Workers inside their cottage or workplace, and those riding a
// train, are out of sight and hidden; those waiting for a train gather in a
// loose huddle on the platform instead of all standing on one spot.

import { Group, Vector3 } from 'three';
import type { GameState, Worker } from '../../simulation';
import { createWorkerModel, type GameModel } from '../models';
import { hashToFraction } from '../world/seededNoise';
import { MotionSmoother, yawFacing } from './MotionSmoother';
import { blendPositions } from './tickBlending';
import { disposeAll, markSelectable, synchroniseViews, type EntityView } from './viewSynchronisation';

/** Waiting workers stand in a ring this far from the station tile's centre. */
const platformHuddleRadiusTiles = 0.3;
/** Moves shorter than this per tick are standing still, so the figure keeps its heading. */
const smallestTurningStepTiles = 0.002;
/** Figures are drawn larger than true scale so they read among the buildings at the default zoom. */
const workerScale = 1.5;

interface WorkerView extends EntityView {
  readonly model: GameModel;
  readonly smoother: MotionSmoother;
  /** Where around the platform this worker likes to wait, in radians. */
  readonly huddleAngle: number;
  facingYaw: number;
}

export class WorkerViews {
  readonly object = new Group();
  private readonly views = new Map<string, WorkerView>();

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'workers';
  }

  synchronise(state: GameState): void {
    synchroniseViews(this.views, state.workers, (worker) => this.createView(worker), this.object);
  }

  update(state: GameState, tickProgress: number, deltaSeconds: number): void {
    for (const [workerId, view] of this.views) {
      const worker = state.workers[workerId];
      if (worker !== undefined) {
        this.placeWorker(worker, view, tickProgress, deltaSeconds);
      }
    }
  }

  dispose(): void {
    disposeAll(this.views, this.object);
  }

  private createView(worker: Worker): WorkerView {
    const model = createWorkerModel();
    model.object.name = `worker ${worker.id}`;
    model.object.scale.setScalar(workerScale);
    markSelectable(model.object, { kind: 'worker', workerId: worker.id });
    const fullTurn = Math.PI * 2;
    const huddleAngle = hashToFraction(0, numberInId(worker.id)) * fullTurn;
    return { object: model.object, model, smoother: new MotionSmoother(), huddleAngle, facingYaw: 0, dispose: () => model.dispose() };
  }

  private placeWorker(worker: Worker, view: WorkerView, tickProgress: number, deltaSeconds: number): void {
    const activity = worker.activity.kind;
    const isVisible = activity === 'walking' || activity === 'waitingForTrain' || activity === 'idle';
    view.model.object.visible = isVisible;
    if (!isVisible) {
      return;
    }
    const position = blendPositions(worker.previousPosition, worker.position, tickProgress);
    let x = position.column;
    let z = position.row;
    if (activity === 'waitingForTrain') {
      x += Math.cos(view.huddleAngle) * platformHuddleRadiusTiles;
      z += Math.sin(view.huddleAngle) * platformHuddleRadiusTiles;
      // Waiting workers look towards the middle of the platform, where the train will stop.
      view.facingYaw = yawFacing(-Math.cos(view.huddleAngle), -Math.sin(view.huddleAngle));
    }
    const stepX = worker.position.column - worker.previousPosition.column;
    const stepZ = worker.position.row - worker.previousPosition.row;
    if (activity === 'walking' && Math.hypot(stepX, stepZ) > smallestTurningStepTiles) {
      view.facingYaw = yawFacing(stepX, stepZ);
    }
    const target = new Vector3(x, Math.max(this.groundHeightAt(x, z), 0), z);
    view.model.object.position.copy(view.smoother.smoothPosition(target, deltaSeconds));
    view.model.object.rotation.y = view.smoother.smoothYaw(view.facingYaw, deltaSeconds);
    view.model.advanceAnimation(deltaSeconds, activity === 'walking');
  }
}

/** The number in an id such as "worker-12", to vary each worker's spot on the platform. */
function numberInId(id: string): number {
  const digits = /\d+/.exec(id);
  return digits === null ? 0 : Number(digits[0]);
}
