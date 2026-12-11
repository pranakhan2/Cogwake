// Draws all scenery with one instanced mesh per model, so a whole forest
// costs a handful of draw calls. Scenery on a tile disappears when a building
// or track takes the tile, and lower quality tiers thin it: trees and rocks a
// little, small decorations (bushes, flowers, grass, beach debris) more.

import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import {
  advanceSceneryWind,
  createCropFieldScenery,
  createIronOreOutcropScenery,
  createPlantScenery,
  createRockScenery,
  createShoreScenery,
  createTreeScenery,
  type InstancedSceneryModel,
} from '../../models';
import { castsShadow, isDecoration, isThinnable, modelKeyOf, standsTall, type SceneryItem, type SceneryKind } from './sceneryKinds';

/** Scenery is sunk this far into the ground so it never floats on a slope. */
const sinkIntoGroundTiles = 0.03;

interface ModelGroup {
  readonly model: InstancedSceneryModel;
  readonly mesh: InstancedMesh;
  readonly items: readonly SceneryItem[];
}

export class SceneryLayer {
  readonly object = new Group();
  private readonly groups: ModelGroup[] = [];

  constructor(items: readonly SceneryItem[], private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'scenery';
    for (const [modelKey, itemsOfModel] of groupByModel(items)) {
      const firstKind = itemsOfModel[0]?.kind;
      if (firstKind !== undefined) {
        this.addModelGroup(modelKey, firstKind, itemsOfModel);
      }
    }
  }

  /**
   * Shows every item whose tile is free, keeping `density` of the thinnable
   * ones, and the square of it of the decorations (at 0.6, about a third).
   * Tiles in front of buildings keep only low scenery.
   */
  refresh(occupiedTileIndices: ReadonlySet<number>, frontageTileIndices: ReadonlySet<number>, density: number): void {
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const upAxis = new Vector3(0, 1, 0);
    const tint = new Color();
    for (const group of this.groups) {
      let shown = 0;
      for (const item of group.items) {
        const isBlockingFrontage = frontageTileIndices.has(item.tileIndex) && standsTall(item.kind);
        if (occupiedTileIndices.has(item.tileIndex) || isBlockingFrontage || !isKeptAt(item, density)) {
          continue;
        }
        const groundHeight = this.groundHeightAt(item.x, item.z) - sinkIntoGroundTiles;
        turn.setFromAxisAngle(upAxis, item.turnRadians);
        matrix.compose(new Vector3(item.x, groundHeight, item.z), turn, new Vector3(item.scale, item.scale, item.scale));
        group.mesh.setMatrixAt(shown, matrix);
        group.mesh.setColorAt(shown, tint.setRGB(...item.tint));
        shown += 1;
      }
      group.mesh.count = shown;
      group.mesh.instanceMatrix.needsUpdate = true;
      if (group.mesh.instanceColor !== null) {
        group.mesh.instanceColor.needsUpdate = true;
      }
      group.mesh.computeBoundingSphere();
    }
  }

  /** Moves the breeze that sways trees and crops (the sway itself is in the models' shared material). */
  advance(deltaSeconds: number): void {
    advanceSceneryWind(deltaSeconds);
  }

  dispose(): void {
    for (const group of this.groups) {
      group.model.dispose();
      group.mesh.dispose();
    }
  }

  private addModelGroup(modelKey: string, kind: SceneryKind, items: readonly SceneryItem[]): void {
    const model = createSceneryModel(kind);
    const mesh = new InstancedMesh(model.geometry, model.material, items.length);
    mesh.name = `scenery ${modelKey}`;
    mesh.castShadow = castsShadow(kind);
    mesh.receiveShadow = true;
    // Gives the mesh its tint colours from the start, so its shader is built with them.
    mesh.setColorAt(0, new Color(1, 1, 1));
    this.object.add(mesh);
    this.groups.push({ model, mesh, items });
  }
}

function isKeptAt(item: SceneryItem, density: number): boolean {
  if (!isThinnable(item.kind)) {
    return true;
  }
  const keptShare = isDecoration(item.kind) ? density * density : density;
  return item.thinningRank < keptShare;
}

function createSceneryModel(kind: SceneryKind): InstancedSceneryModel {
  switch (kind.category) {
    case 'tree':
      return createTreeScenery(kind.variant);
    case 'rock':
      return createRockScenery(kind.variant);
    case 'oreOutcrop':
      return createIronOreOutcropScenery();
    case 'crops':
      return createCropFieldScenery(kind.variant);
    case 'plant':
      return createPlantScenery(kind.variant);
    case 'shore':
      return createShoreScenery(kind.variant);
  }
}

function groupByModel(items: readonly SceneryItem[]): Map<string, SceneryItem[]> {
  const groups = new Map<string, SceneryItem[]>();
  for (const item of items) {
    const key = modelKeyOf(item.kind);
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [item]);
    } else {
      group.push(item);
    }
  }
  return groups;
}
