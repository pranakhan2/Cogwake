// Every hand cart out on a trip, pushed along the roads by its worker: one
// instanced mesh for all the carts and one for all their loads, each load
// tinted by what it carries. Carts waiting at home are in the yard, out of
// sight. Positions are blended between ticks and headings eased, so carts
// roll smoothly round bends; on a road bridge they ride on the deck.

import { Euler, Group, Matrix4, Quaternion, Vector3 } from 'three';
import type { WorldPosition } from '../../../simulation';
import { cartPlacements, type CartFleet, type RoadNetwork } from '../../../simulation/roads';
import { cartLoadColours, createHandCartFleetModel, type HandCartFleetModel } from '../../models/vehicles/handCart';
import { yawFacing } from '../MotionSmoother';
import { blendPositions } from '../tickBlending';
import { roadBridgeDeckHeight } from './roadBridgeGeometry';

/** Room for this many carts before the instanced meshes are rebuilt larger. */
const initialCapacity = 48;
/** How quickly a cart swings round to its new heading, per second. */
const turnRate = 9;
/** Steps longer than this in one tick are a cart put back at home, not travel; they are not blended. */
const longestBlendedStepTiles = 1.5;

interface CartMotion {
  previous: WorldPosition;
  latest: WorldPosition;
  latestTick: number;
  yaw: number;
}

export class CartViews {
  readonly object = new Group();
  private model: HandCartFleetModel;
  private readonly motions = new Map<string, CartMotion>();
  private readonly matrix = new Matrix4();
  private readonly rotation = new Quaternion();
  private readonly position = new Vector3();
  private readonly scale = new Vector3(1, 1, 1);
  private readonly hidden = new Vector3(0, 0, 0);

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'hand carts';
    this.model = this.createModel(initialCapacity);
  }

  update(fleet: CartFleet, roads: RoadNetwork, tick: number, tickProgress: number, deltaSeconds: number): void {
    const placements = cartPlacements(fleet);
    if (placements.length > this.model.carts.instanceMatrix.count) {
      this.object.remove(this.model.carts, this.model.loads);
      this.model.dispose();
      this.model = this.createModel(placements.length * 2);
    }
    const seen = new Set<string>();
    const onTheMove = placements.filter((placement) => placement.isMoving || placement.load !== null);
    onTheMove.forEach((placement, index) => {
      seen.add(placement.cartId);
      const motion = this.motionOf(placement.cartId, placement.position, tick);
      const shown = blendPositions(motion.previous, motion.latest, tickProgress);
      const targetYaw = yawFacing(placement.heading.column, placement.heading.row);
      motion.yaw += wrapAngle(targetYaw - motion.yaw) * Math.min(turnRate * deltaSeconds, 1);
      this.position.set(shown.column, this.heightAt(shown, roads), shown.row);
      this.rotation.setFromEuler(new Euler(0, motion.yaw, 0));
      this.matrix.compose(this.position, this.rotation, this.scale);
      this.model.carts.setMatrixAt(index, this.matrix);
      const load = placement.load;
      this.matrix.compose(this.position, this.rotation, load === null ? this.hidden : this.scale);
      this.model.loads.setMatrixAt(index, this.matrix);
      this.model.loads.setColorAt(index, cartLoadColours[load?.resource ?? 'wood']);
    });
    for (const cartId of this.motions.keys()) {
      if (!seen.has(cartId)) {
        this.motions.delete(cartId);
      }
    }
    this.model.carts.count = onTheMove.length;
    this.model.loads.count = onTheMove.length;
    this.model.carts.instanceMatrix.needsUpdate = true;
    this.model.loads.instanceMatrix.needsUpdate = true;
    if (this.model.loads.instanceColor !== null) {
      this.model.loads.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.model.dispose();
  }

  private createModel(capacity: number): HandCartFleetModel {
    const model = createHandCartFleetModel(capacity);
    this.object.add(model.carts, model.loads);
    return model;
  }

  /** Remembers where a cart was a tick ago, so it can be drawn part-way to where it is now. */
  private motionOf(cartId: string, position: WorldPosition, tick: number): CartMotion {
    const known = this.motions.get(cartId);
    if (known === undefined) {
      const motion = { previous: position, latest: position, latestTick: tick, yaw: 0 };
      this.motions.set(cartId, motion);
      return motion;
    }
    if (tick !== known.latestTick) {
      known.previous = known.latest;
      known.latestTick = tick;
    }
    known.latest = position;
    if (Math.hypot(known.latest.column - known.previous.column, known.latest.row - known.previous.row) > longestBlendedStepTiles) {
      known.previous = known.latest;
    }
    return known;
  }

  private heightAt(position: WorldPosition, roads: RoadNetwork): number {
    const road = roads.tilesByKey[`${Math.round(position.column)},${Math.round(position.row)}`];
    if (road?.isBridge === true) {
      return roadBridgeDeckHeight(road.level);
    }
    return this.groundHeightAt(position.column, position.row);
  }
}

function wrapAngle(radians: number): number {
  return Math.atan2(Math.sin(radians), Math.cos(radians));
}
