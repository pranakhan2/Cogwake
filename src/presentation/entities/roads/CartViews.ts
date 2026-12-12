// Every hand cart out on a trip, pushed along the roads by its worker: one
// instanced mesh for all the carts and one for all their loads, each load
// tinted by what it carries. Carts waiting at home are in the yard, out of
// sight. Positions are blended between ticks and headings eased, so carts
// roll smoothly round bends; on a road bridge they ride on the deck. Each
// pusher walks at the pace its cart really moves (see CartGait).

import { Euler, Group, Matrix4, Quaternion, Vector3 } from 'three';
import type { WorldPosition } from '../../../simulation';
import { cartPlacements, type CartFleet, type RoadNetwork } from '../../../simulation/roads';
import { cartLoadColours, createHandCartFleetModel, type HandCartFleetModel } from '../../models/vehicles/handCart';
import { hashToFraction } from '../../world/seededNoise';
import { yawFacing } from '../MotionSmoother';
import { blendPositions } from '../tickBlending';
import { CartGait } from './CartGait';
import { roadBridgeDeckHeight } from './roadBridgeGeometry';

/** Room for this many carts before the instanced meshes are rebuilt larger. */
const initialCapacity = 48;
/** How quickly a cart swings round to its new heading, per second. */
const turnRate = 9;
/** Steps longer than this in one tick are a cart put back at home, not travel; they are not blended. */
const longestBlendedStepTiles = 1.5;
/**
 * A cart out of sight this long is forgotten. Shorter gaps (a frame between
 * one leg of a trip and the next) keep its stride and wheels where they were.
 */
const forgetUnseenCartSeconds = 2;
/** The ground is sampled this far ahead of and behind a cart to tell uphill from down. */
const slopeSampleTiles = 0.25;

interface CartMotion {
  previous: WorldPosition;
  latest: WorldPosition;
  latestTick: number;
  /** Where the cart was drawn last frame, to measure how far it has rolled. */
  shown: WorldPosition;
  yaw: number;
  readonly gait: CartGait;
  lastSeenSeconds: number;
}

/** One cart's animation, for development checks. */
export interface CartAnimationReadout {
  readonly cartId: string;
  readonly isMoving: boolean;
  /** Where the cart is drawn now. */
  readonly column: number;
  readonly row: number;
  readonly groundSpeedTilesPerSecond: number;
  readonly stridePhase: number;
  readonly legSwingRadians: number;
  readonly leanRadians: number;
  readonly wheelAngleRadians: number;
}

export class CartViews {
  readonly object = new Group();
  private model: HandCartFleetModel;
  private readonly motions = new Map<string, CartMotion>();
  private readonly inSight = new Set<string>();
  private readonly moving = new Set<string>();
  private elapsedSeconds = 0;
  private readonly matrix = new Matrix4();
  private readonly rotation = new Quaternion();
  private readonly position = new Vector3();
  private readonly scale = new Vector3(1, 1, 1);
  private readonly loadScale = new Vector3();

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
    this.elapsedSeconds += deltaSeconds;
    this.inSight.clear();
    this.moving.clear();
    const poses = this.model.poses.array as Float32Array;
    const onTheMove = placements.filter((placement) => placement.isMoving || placement.load !== null);
    onTheMove.forEach((placement, index) => {
      this.inSight.add(placement.cartId);
      if (placement.isMoving) {
        this.moving.add(placement.cartId);
      }
      const motion = this.motionOf(placement.cartId, placement.position, tick, placement.load !== null);
      motion.lastSeenSeconds = this.elapsedSeconds;
      const shown = blendPositions(motion.previous, motion.latest, tickProgress);
      const rolled = Math.hypot(shown.column - motion.shown.column, shown.row - motion.shown.row);
      motion.shown = shown;
      const heading = placement.heading;
      motion.gait.advance({ distanceTiles: rolled > longestBlendedStepTiles ? 0 : rolled, isLoaded: placement.load !== null, slope: this.slopeAlong(shown, heading, roads) }, deltaSeconds);
      motion.gait.writePose(poses, index);
      const targetYaw = yawFacing(heading.column, heading.row);
      motion.yaw += wrapAngle(targetYaw - motion.yaw) * Math.min(turnRate * deltaSeconds, 1);
      this.position.set(shown.column, this.heightAt(shown, roads), shown.row);
      this.rotation.setFromEuler(new Euler(0, motion.yaw, 0));
      this.matrix.compose(this.position, this.rotation, this.scale);
      this.model.carts.setMatrixAt(index, this.matrix);
      const loadSize = motion.gait.loadShown < 0.02 ? 0 : motion.gait.loadShown;
      this.matrix.compose(this.position, this.rotation, this.loadScale.setScalar(loadSize));
      this.model.loads.setMatrixAt(index, this.matrix);
      this.model.loads.setColorAt(index, cartLoadColours[placement.load?.resource ?? 'wood']);
    });
    for (const [cartId, motion] of this.motions) {
      if (this.elapsedSeconds - motion.lastSeenSeconds > forgetUnseenCartSeconds) {
        this.motions.delete(cartId);
      }
    }
    this.model.carts.count = onTheMove.length;
    this.model.loads.count = onTheMove.length;
    this.model.carts.instanceMatrix.needsUpdate = true;
    this.model.loads.instanceMatrix.needsUpdate = true;
    this.model.poses.needsUpdate = true;
    if (this.model.loads.instanceColor !== null) {
      this.model.loads.instanceColor.needsUpdate = true;
    }
  }

  /** How every cart in sight is animated now, for development checks. */
  animations(): CartAnimationReadout[] {
    return [...this.motions].filter(([cartId]) => this.inSight.has(cartId)).map(([cartId, { gait, shown }]) => ({
      cartId,
      isMoving: this.moving.has(cartId),
      column: shown.column,
      row: shown.row,
      groundSpeedTilesPerSecond: gait.groundSpeed,
      stridePhase: gait.walk.stridePhase,
      legSwingRadians: gait.walk.legSwing,
      leanRadians: gait.lean,
      wheelAngleRadians: gait.wheelAngle,
    }));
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
  private motionOf(cartId: string, position: WorldPosition, tick: number, isLoaded: boolean): CartMotion {
    const known = this.motions.get(cartId);
    if (known === undefined) {
      const gait = new CartGait(hashToFraction(0, stringHash(cartId)));
      gait.loadShown = isLoaded ? 1 : 0;
      const motion = { previous: position, latest: position, latestTick: tick, shown: position, yaw: 0, gait, lastSeenSeconds: this.elapsedSeconds };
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

  /** Rise over run along the heading at the cart: positive uphill. */
  private slopeAlong(at: WorldPosition, heading: { readonly column: number; readonly row: number }, roads: RoadNetwork): number {
    const ahead = { column: at.column + heading.column * slopeSampleTiles, row: at.row + heading.row * slopeSampleTiles };
    const behind = { column: at.column - heading.column * slopeSampleTiles, row: at.row - heading.row * slopeSampleTiles };
    return (this.heightAt(ahead, roads) - this.heightAt(behind, roads)) / (2 * slopeSampleTiles);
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

/** A number from a cart id, so each cart keeps its own place in the stride. */
function stringHash(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  return hash;
}
