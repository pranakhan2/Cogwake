// Draws all scenery with one instanced mesh per model, so a whole forest
// costs a handful of draw calls. Scenery on a tile disappears when a building
// or track takes the tile, and lower quality tiers thin the forest a little.

import { Group, InstancedMesh, Matrix4, Quaternion, Vector3, type Material } from 'three';
import {
  createCropPatchScenery,
  createIronOreOutcropScenery,
  createRockScenery,
  createTreeScenery,
  type InstancedSceneryModel,
} from '../../models';
import { modelKeyOf, type SceneryItem, type SceneryKind } from './sceneryScatter';
import { createSwayingMaterial, type WindClock } from './windSway';

/** Scenery is sunk this far into the ground so it never floats on a slope. */
const sinkIntoGroundTiles = 0.03;
const treeSwayTiles = 0.035;
const cropSwayTiles = 0.25;

interface ModelGroup {
  readonly model: InstancedSceneryModel;
  readonly mesh: InstancedMesh;
  readonly items: readonly SceneryItem[];
  readonly swayingMaterial: Material | null;
}

export class SceneryLayer {
  readonly object = new Group();
  private readonly groups: ModelGroup[] = [];
  private readonly clock: WindClock = { windTime: { value: 0 } };

  constructor(items: readonly SceneryItem[], private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'scenery';
    for (const [modelKey, itemsOfModel] of groupByModel(items)) {
      const firstKind = itemsOfModel[0]?.kind;
      if (firstKind !== undefined) {
        this.addModelGroup(modelKey, firstKind, itemsOfModel);
      }
    }
  }

  /** Shows every item whose tile is free, keeping `density` of the thinnable ones. */
  refresh(occupiedTileIndices: ReadonlySet<number>, density: number): void {
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const upAxis = new Vector3(0, 1, 0);
    for (const group of this.groups) {
      let shown = 0;
      for (const item of group.items) {
        const isThinnable = item.kind.category === 'tree' || item.kind.category === 'rock';
        if (occupiedTileIndices.has(item.tileIndex) || (isThinnable && item.thinningRank >= density)) {
          continue;
        }
        const groundHeight = this.groundHeightAt(item.x, item.z) - sinkIntoGroundTiles;
        turn.setFromAxisAngle(upAxis, item.turnRadians);
        matrix.compose(new Vector3(item.x, groundHeight, item.z), turn, new Vector3(item.scale, item.scale, item.scale));
        group.mesh.setMatrixAt(shown, matrix);
        shown += 1;
      }
      group.mesh.count = shown;
      group.mesh.instanceMatrix.needsUpdate = true;
      group.mesh.computeBoundingSphere();
    }
  }

  advance(elapsedSeconds: number): void {
    this.clock.windTime.value = elapsedSeconds;
  }

  dispose(): void {
    for (const group of this.groups) {
      group.model.dispose();
      group.swayingMaterial?.dispose();
      group.mesh.dispose();
    }
  }

  private addModelGroup(modelKey: string, kind: SceneryKind, items: readonly SceneryItem[]): void {
    const model = createSceneryModel(kind);
    const swayTiles = kind.category === 'tree' ? treeSwayTiles : kind.category === 'crops' ? cropSwayTiles : 0;
    const swayingMaterial = swayTiles > 0 ? createSwayingMaterial(model.material, this.clock, swayTiles) : null;
    const mesh = new InstancedMesh(model.geometry, swayingMaterial ?? model.material, items.length);
    mesh.name = `scenery ${modelKey}`;
    // Crops are low and flat; their shadows would cost more than they add.
    mesh.castShadow = kind.category !== 'crops';
    mesh.receiveShadow = true;
    this.object.add(mesh);
    this.groups.push({ model, mesh, items, swayingMaterial });
  }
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
      return createCropPatchScenery();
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
