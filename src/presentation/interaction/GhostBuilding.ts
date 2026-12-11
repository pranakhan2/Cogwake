// A see-through preview of the building about to be placed, standing on the
// tile under the pointer: warm and clear where it may be built, tinted red
// where it may not.

import { Color, Mesh, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import type { BuildingKind } from '../../game-data';
import type { TileCoordinate } from '../../simulation';
import { createBuildingModel, type GameModel } from '../models';

const ghostOpacity = 0.62;
const validTint = new Color('#ffe2a0');
const invalidTint = new Color('#e0412a');

export class GhostBuilding {
  private model: GameModel | null = null;
  private kind: BuildingKind | null = null;
  private readonly ghostMaterials: MeshStandardMaterial[] = [];

  constructor(private readonly parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {}

  show(kind: BuildingKind, tile: TileCoordinate, canBuild: boolean, yaw: number): void {
    if (this.kind !== kind) {
      this.replaceModel(kind);
    }
    const model = this.model;
    if (model === null) {
      return;
    }
    model.object.visible = true;
    model.object.position.set(tile.column, Math.max(this.groundHeightAt(tile.column, tile.row), 0), tile.row);
    model.object.rotation.y = yaw;
    for (const material of this.ghostMaterials) {
      material.emissive.copy(canBuild ? validTint : invalidTint).multiplyScalar(canBuild ? 0.25 : 0.6);
    }
  }

  hide(): void {
    if (this.model !== null) {
      this.model.object.visible = false;
    }
  }

  advance(deltaSeconds: number): void {
    this.model?.advanceAnimation(deltaSeconds, true);
  }

  dispose(): void {
    this.removeModel();
  }

  private replaceModel(kind: BuildingKind): void {
    this.removeModel();
    this.kind = kind;
    this.model = createBuildingModel(kind);
    // Library materials are shared with real buildings, so the ghost gets its own see-through copies.
    this.model.object.traverse((part) => {
      if (part instanceof Mesh) {
        part.castShadow = false;
        part.material = Array.isArray(part.material) ? part.material.map((material: Material) => this.ghostCopy(material)) : this.ghostCopy(part.material);
      }
    });
    this.parent.add(this.model.object);
  }

  private ghostCopy(material: Material): Material {
    const copy = material.clone();
    copy.transparent = true;
    copy.opacity = ghostOpacity;
    copy.depthWrite = false;
    if ('emissive' in copy && copy.emissive instanceof Color) {
      this.ghostMaterials.push(copy as MeshStandardMaterial);
    }
    return copy;
  }

  private removeModel(): void {
    if (this.model !== null) {
      this.parent.remove(this.model.object);
      this.model.object.traverse((part) => {
        if (part instanceof Mesh) {
          const materials: Material[] = Array.isArray(part.material) ? part.material : [part.material];
          materials.forEach((material) => material.dispose());
        }
      });
      this.model.dispose();
    }
    this.model = null;
    this.kind = null;
    this.ghostMaterials.length = 0;
  }
}
