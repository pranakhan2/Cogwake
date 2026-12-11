// Floating brass emblems over the buildings that need the player's help
// (the interface chooses which). Each pops up over its building's roof,
// bobs gently, always turns its face to the camera and grows a little as the
// camera pulls back, so it can still be spotted from far out. Over a
// construction site it floats above the site's progress ring. When a
// building no longer needs help its emblem shrinks away.

import { Box3, Group, Mesh, type Object3D, type Vector3 } from 'three';
import type { BuildingId, GameState } from '../../simulation';
import { attentionMarkerPointDepth, createAttentionMarkerObject } from '../models';

/** Gap between a building's roof and the tip of its emblem's point. */
const gapAboveRoofTiles = 0.12;
/** Gap between whatever else floats over a building (a progress ring) and the tip of its emblem's point. */
const gapAboveClearanceTiles = 0.03;
/** Tall chimneys and stacks rise past this; the emblem stays down by the roof beside them. */
const highestRoofTiles = 0.95;
const bobHeightTiles = 0.045;
const bobsPerSecond = 0.55;
const appearSeconds = 0.4;
const disappearSeconds = 0.25;
/** Emblems keep their size on screen roughly steady beyond this camera distance, up to a limit. */
const sizeSteadyFromDistanceTiles = 11;
const largestDistanceGrowth = 3;

interface Marker {
  readonly object: Object3D;
  /** Where the emblem's middle floats above the ground the building stands on. */
  readonly heightAboveBase: number;
  readonly bobPhase: number;
  /** 0 hidden, 1 fully shown. */
  shown: number;
  isLeaving: boolean;
}

export class AttentionMarkers {
  readonly object = new Group();
  private readonly markers = new Map<BuildingId, Marker>();
  private wanted = new Set<BuildingId>();
  private elapsedSeconds = 0;

  constructor() {
    this.object.name = 'attention markers';
  }

  /** Marks exactly these buildings; any others marked before are let go. */
  setBuildings(buildingIds: readonly BuildingId[]): void {
    this.wanted = new Set(buildingIds);
  }

  update(
    state: GameState,
    modelOfBuilding: (buildingId: BuildingId) => Object3D | null,
    /** How high above a building's base its emblem's point must stay, to clear what else floats there. */
    clearanceOf: (buildingId: BuildingId) => number,
    cameraPosition: Vector3,
    cameraDistanceTiles: number,
    deltaSeconds: number,
  ): void {
    this.elapsedSeconds += deltaSeconds;
    for (const buildingId of this.wanted) {
      const model = modelOfBuilding(buildingId);
      if (!this.markers.has(buildingId) && model !== null && state.buildings[buildingId] !== undefined) {
        this.markers.set(buildingId, this.createMarker(model));
      }
    }
    const distanceGrowth = Math.min(Math.max(cameraDistanceTiles / sizeSteadyFromDistanceTiles, 1), largestDistanceGrowth);
    for (const [buildingId, marker] of this.markers) {
      const model = modelOfBuilding(buildingId);
      marker.isLeaving = !this.wanted.has(buildingId) || model === null;
      marker.shown += deltaSeconds / (marker.isLeaving ? -disappearSeconds : appearSeconds);
      marker.shown = Math.min(marker.shown, 1);
      if (marker.shown <= 0 || model === null) {
        this.removeMarker(buildingId, marker);
        continue;
      }
      this.placeMarker(marker, model, clearanceOf(buildingId), cameraPosition, distanceGrowth);
    }
  }

  dispose(): void {
    for (const [buildingId, marker] of this.markers) {
      this.removeMarker(buildingId, marker);
    }
  }

  private createMarker(model: Object3D): Marker {
    const object = createAttentionMarkerObject();
    this.object.add(object);
    const roofHeight = Math.min(new Box3().setFromObject(model).max.y - model.position.y, highestRoofTiles);
    return {
      object,
      heightAboveBase: roofHeight + gapAboveRoofTiles + attentionMarkerPointDepth,
      bobPhase: model.position.x * 1.3 + model.position.z * 0.7,
      shown: 0,
      isLeaving: false,
    };
  }

  private placeMarker(marker: Marker, model: Object3D, clearance: number, cameraPosition: Vector3, distanceGrowth: number): void {
    const bob = Math.sin((this.elapsedSeconds * bobsPerSecond + marker.bobPhase) * Math.PI * 2) * bobHeightTiles;
    const size = popInScale(marker.shown) * distanceGrowth;
    const { x, y, z } = model.position;
    const heightAboveBase = Math.max(marker.heightAboveBase, clearance + gapAboveClearanceTiles + attentionMarkerPointDepth);
    // Grown emblems float a little higher, so the point still clears the roof.
    marker.object.position.set(x, y + heightAboveBase + (distanceGrowth - 1) * attentionMarkerPointDepth + bob, z);
    marker.object.rotation.y = Math.atan2(cameraPosition.x - x, cameraPosition.z - z);
    marker.object.scale.setScalar(size);
  }

  private removeMarker(buildingId: BuildingId, marker: Marker): void {
    marker.object.removeFromParent();
    marker.object.traverse((child) => {
      if (child instanceof Mesh) child.geometry.dispose();
    });
    this.markers.delete(buildingId);
  }
}

/** Overshoots a touch before settling, so the emblem seems to spring up. */
function popInScale(shown: number): number {
  const overshoot = 1.6;
  const progress = shown - 1;
  return Math.max(0, 1 + (overshoot + 1) * progress ** 3 + overshoot * progress ** 2);
}
