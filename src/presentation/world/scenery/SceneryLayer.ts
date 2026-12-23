// Draws all scenery with one instanced mesh per model, so a whole forest
// costs a handful of draw calls. Scenery on a tile disappears when a building
// or track takes the tile, and lower quality tiers thin it: trees and rocks a
// little, small decorations (bushes, flowers, grass, beach debris) more.
// Scenery on worked land takes its size and tint from the land's stock (see
// LandStockView); when that changes only the items on the changed tiles are
// placed again, never the whole layer.

import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import {
  advanceSceneryWind,
  createCropFieldScenery,
  createCutStoneScenery,
  createClayOutcropScenery,
  createAetherOutcropScenery,
  createCopperOutcropScenery,
  createCoalOutcropScenery,
  createIronOreOutcropScenery,
  createPlantScenery,
  createRockScenery,
  createShoreScenery,
  createStumpScenery,
  createTreeScenery,
  type InstancedSceneryModel,
} from '../../models';
import { landShapeOf } from './landScenery';
import type { LandStockView } from './LandStockView';
import { castsShadow, isDecoration, isThinnable, modelKeyOf, standsTall, type SceneryItem, type SceneryKind } from './sceneryKinds';

/** Scenery is sunk this far into the ground so it never floats on a slope. */
const sinkIntoGroundTiles = 0.03;

interface ModelGroup {
  readonly model: InstancedSceneryModel;
  readonly mesh: InstancedMesh;
  readonly items: readonly SceneryItem[];
}

/** Where an item was put by the latest refresh: its mesh and instance slot. */
interface ItemPlacement {
  readonly group: ModelGroup;
  readonly slot: number;
}

const upAxis = new Vector3(0, 1, 0);

export class SceneryLayer {
  readonly object = new Group();
  private readonly groups: ModelGroup[] = [];
  private readonly placements = new Map<SceneryItem, ItemPlacement>();
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly position = new Vector3();
  private readonly size = new Vector3();
  private readonly tint = new Color();

  constructor(
    items: readonly SceneryItem[],
    private readonly groundHeightAt: (x: number, z: number) => number,
    private readonly landStock: LandStockView,
  ) {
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
    this.placements.clear();
    for (const group of this.groups) {
      let shown = 0;
      for (const item of group.items) {
        const isBlockingFrontage = frontageTileIndices.has(item.tileIndex) && standsTall(item.kind);
        if (occupiedTileIndices.has(item.tileIndex) || isBlockingFrontage || !isKeptAt(item, density)) {
          continue;
        }
        this.placeItem(group, shown, item);
        this.placements.set(item, { group, slot: shown });
        shown += 1;
      }
      group.mesh.count = shown;
      markChanged(group.mesh);
      group.mesh.computeBoundingSphere();
    }
  }

  /** Places these items again after the land under them changed; items not shown are skipped. */
  redraw(items: readonly SceneryItem[]): void {
    const changedMeshes = new Set<InstancedMesh>();
    for (const item of items) {
      const placement = this.placements.get(item);
      if (placement !== undefined) {
        this.placeItem(placement.group, placement.slot, item);
        changedMeshes.add(placement.group.mesh);
      }
    }
    changedMeshes.forEach(markChanged);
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

  private placeItem(group: ModelGroup, slot: number, item: SceneryItem): void {
    const shape = landShapeOf(item.landPart, this.landStock.look(item.tileIndex));
    const scale = item.scale * shape.scale;
    this.position.set(item.x, this.groundHeightAt(item.x, item.z) - sinkIntoGroundTiles, item.z);
    this.turn.setFromAxisAngle(upAxis, item.turnRadians);
    this.size.set(scale, scale * shape.heightScale, scale);
    group.mesh.setMatrixAt(slot, this.matrix.compose(this.position, this.turn, this.size));
    const [red, green, blue] = item.tint;
    group.mesh.setColorAt(slot, this.tint.setRGB(red * shape.tint[0], green * shape.tint[1], blue * shape.tint[2]));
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

function markChanged(mesh: InstancedMesh): void {
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor !== null) {
    mesh.instanceColor.needsUpdate = true;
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
    case 'coalOutcrop':
      return createCoalOutcropScenery();
    case 'clayOutcrop':
      return createClayOutcropScenery();
    case 'copperOutcrop':
      return createCopperOutcropScenery();
    case 'aetherOutcrop':
      return createAetherOutcropScenery();
    case 'crops':
      return createCropFieldScenery(kind.variant);
    case 'plant':
      return createPlantScenery(kind.variant);
    case 'shore':
      return createShoreScenery(kind.variant);
    case 'stump':
      return createStumpScenery();
    case 'cutStone':
      return createCutStoneScenery();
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
