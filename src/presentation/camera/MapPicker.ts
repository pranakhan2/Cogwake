// Finds what is under a tap or the pointer. Small moving things (workers,
// trains, ships) are found by distance on screen with a finger-sized
// allowance, because hitting a tiny figure exactly is hard on a phone.
// Buildings are found by their shape. Otherwise the ray is followed down to
// the ground (or the sea surface) to find the tile.

import { Raycaster, Vector2, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { TileCoordinate } from '../../simulation';
import type { Selection } from '../../session/InteractionState';
import { selectionOf } from '../entities/viewSynchronisation';

/** How far from a small moving thing, in CSS pixels, a tap still counts as touching it. */
const fingerReachPixels = 26;
const rayMarchStepTiles = 0.2;
const farthestGroundDistanceTiles = 400;
const refinementSteps = 10;

export interface PickSources {
  readonly camera: PerspectiveCamera;
  /** Size of the drawing area in CSS pixels. */
  readonly viewportPixels: Vector2;
  /** Model roots of workers, train cars and ships, each tagged with its selection. */
  readonly smallMovingObjects: () => Iterable<Object3D>;
  /** Building model roots, hit by their actual meshes. */
  readonly buildingObjects: Object3D;
  readonly groundHeightAt: (x: number, z: number) => number;
}

export class MapPicker {
  private readonly raycaster = new Raycaster();

  constructor(private readonly sources: PickSources) {}

  /** The selection under a screen point (normalised device coordinates), or the tile there if nothing else. */
  pick(screenPoint: Vector2): Selection | null {
    const thing = this.thingAt(screenPoint);
    if (thing !== null) {
      return thing;
    }
    const tile = this.tileAt(screenPoint);
    return tile === null ? null : { kind: 'tile', tile };
  }

  /** The building, vehicle or worker under a screen point, or null if there is only ground. */
  thingAt(screenPoint: Vector2): Selection | null {
    const nearbyMover = this.nearestSmallMovingThing(screenPoint);
    if (nearbyMover !== null) {
      return nearbyMover;
    }
    this.raycaster.setFromCamera(screenPoint, this.sources.camera);
    const [buildingHit] = this.raycaster.intersectObject(this.sources.buildingObjects, true);
    return selectionOf(buildingHit?.object ?? null);
  }

  /** Where the view ray through a screen point first meets the ground or the sea surface. */
  groundPointAt(screenPoint: Vector2): Vector3 | null {
    this.raycaster.setFromCamera(screenPoint, this.sources.camera);
    const { origin, direction } = this.raycaster.ray;
    const surfaceAt = (x: number, z: number) => Math.max(this.sources.groundHeightAt(x, z), 0);
    const pointAt = (distance: number) => origin.clone().addScaledVector(direction, distance);
    let above = 0;
    for (let distance = rayMarchStepTiles; distance < farthestGroundDistanceTiles; distance += rayMarchStepTiles) {
      const point = pointAt(distance);
      if (point.y <= surfaceAt(point.x, point.z)) {
        let below = distance;
        for (let step = 0; step < refinementSteps; step += 1) {
          const middle = (above + below) / 2;
          const middlePoint = pointAt(middle);
          if (middlePoint.y <= surfaceAt(middlePoint.x, middlePoint.z)) {
            below = middle;
          } else {
            above = middle;
          }
        }
        return pointAt(below);
      }
      above = distance;
    }
    return null;
  }

  tileAt(screenPoint: Vector2): TileCoordinate | null {
    const point = this.groundPointAt(screenPoint);
    return point === null ? null : { column: Math.round(point.x), row: Math.round(point.z) };
  }

  private nearestSmallMovingThing(screenPoint: Vector2): Selection | null {
    const { viewportPixels, camera } = this.sources;
    const tapPixels = new Vector2((screenPoint.x + 1) * 0.5 * viewportPixels.x, (1 - screenPoint.y) * 0.5 * viewportPixels.y);
    let nearest: Selection | null = null;
    let nearestDistance = fingerReachPixels;
    const worldPosition = new Vector3();
    for (const object of this.sources.smallMovingObjects()) {
      if (!object.visible) {
        continue;
      }
      object.getWorldPosition(worldPosition);
      // Aim at the middle of the figure or vehicle rather than its feet.
      worldPosition.y += 0.12;
      const projected = worldPosition.project(camera);
      if (projected.z > 1) {
        continue;
      }
      const objectPixels = new Vector2((projected.x + 1) * 0.5 * viewportPixels.x, (1 - projected.y) * 0.5 * viewportPixels.y);
      const distance = objectPixels.distanceTo(tapPixels);
      const selection = selectionOf(object);
      if (distance < nearestDistance && selection !== null) {
        nearest = selection;
        nearestDistance = distance;
      }
    }
    return nearest;
  }
}
