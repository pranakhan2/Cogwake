// Quiet plaques over producers whose land is running thin: those the land
// slows down (or stops) because little is left in their reach. Each plaque
// grows in gently beside its building's roof, turns to face the camera and
// shrinks away once the land has grown back. Read straight from the
// GameState every frame; there are only ever a handful of producers.

import { Box3, Group, Mesh, type Object3D, type Vector3 } from 'three';
import type { BuildingId, GameState } from '../../simulation';
import { createThinLandMarkerObject } from '../models';

/** Floats this far above the roof, off to one side so an attention emblem above it still has room. */
const heightAboveRoofTiles = 0.1;
const sideOffsetTiles = 0.28;
/** Tall chimneys rise past this; the plaque stays down by the roof beside them. */
const highestRoofTiles = 0.9;
const fadeSeconds = 0.8;
const swaySpeed = 0.8;
const swayRadians = 0.12;

interface Plaque {
  readonly object: Object3D;
  readonly heightAboveBase: number;
  /** 0 hidden, 1 fully shown. */
  shown: number;
}

export class ThinLandMarkers {
  readonly object = new Group();
  private readonly plaques = new Map<BuildingId, Plaque>();
  private elapsedSeconds = 0;

  constructor() {
    this.object.name = 'thin land markers';
  }

  update(state: GameState, modelOfBuilding: (buildingId: BuildingId) => Object3D | null, cameraPosition: Vector3, deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    const thin = new Set(Object.entries(state.naturalResources.producers).filter(([, harvest]) => harvest.pace < 1).map(([buildingId]) => buildingId));
    for (const buildingId of thin) {
      const model = modelOfBuilding(buildingId);
      if (!this.plaques.has(buildingId) && model !== null) {
        this.plaques.set(buildingId, this.createPlaque(model));
      }
    }
    for (const [buildingId, plaque] of this.plaques) {
      const model = modelOfBuilding(buildingId);
      const isWanted = thin.has(buildingId) && model !== null;
      plaque.shown = Math.min(1, plaque.shown + (isWanted ? 1 : -1) * (deltaSeconds / fadeSeconds));
      if (plaque.shown <= 0 || model === null) {
        this.removePlaque(buildingId, plaque);
        continue;
      }
      this.placePlaque(plaque, model, cameraPosition);
    }
  }

  dispose(): void {
    for (const [buildingId, plaque] of this.plaques) {
      this.removePlaque(buildingId, plaque);
    }
  }

  private createPlaque(model: Object3D): Plaque {
    const object = createThinLandMarkerObject();
    this.object.add(object);
    const roofHeight = Math.min(new Box3().setFromObject(model).max.y - model.position.y, highestRoofTiles);
    return { object, heightAboveBase: roofHeight + heightAboveRoofTiles, shown: 0 };
  }

  private placePlaque(plaque: Plaque, model: Object3D, cameraPosition: Vector3): void {
    const { x, y, z } = model.position;
    const facing = Math.atan2(cameraPosition.x - x, cameraPosition.z - z);
    // Off to the camera's right of the building, so the plaque never sits on the roof ridge.
    const sideX = Math.cos(facing) * sideOffsetTiles;
    const sideZ = -Math.sin(facing) * sideOffsetTiles;
    plaque.object.position.set(x + sideX, y + plaque.heightAboveBase, z + sideZ);
    plaque.object.rotation.set(0, facing, Math.sin(this.elapsedSeconds * swaySpeed + x) * swayRadians);
    plaque.object.scale.setScalar(easeOut(plaque.shown));
  }

  private removePlaque(buildingId: BuildingId, plaque: Plaque): void {
    plaque.object.removeFromParent();
    plaque.object.traverse((child) => {
      if (child instanceof Mesh) child.geometry.dispose();
    });
    this.plaques.delete(buildingId);
  }
}

function easeOut(shown: number): number {
  return 1 - (1 - shown) ** 3;
}
