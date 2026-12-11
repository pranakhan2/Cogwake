// The model library: every building, vehicle, person and piece of scenery the
// world draws, built in code. Each function can later be swapped for an
// artist-made glTF model without changing its signature.
// See docs/ART_GUIDE.md, "Model contract".

import { BoxGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { BuildingKind } from '../../game-data/buildings';
import type { GameModel } from './GameModel';

export type { GameModel } from './GameModel';

/** Scenery drawn in hundreds: one merged geometry plus one material, ready for InstancedMesh. */
export interface InstancedSceneryModel {
  /** Origin on the ground at the item's centre; vertex colours carry the palette. */
  readonly geometry: BufferGeometry;
  /** Shared by every scenery model; owned by the library, do not dispose it. */
  readonly material: Material;
  /** Frees the geometry. The shared material stays alive for other scenery. */
  dispose(): void;
}

export type TreeVariant = 'tallConifer' | 'youngConifer' | 'roundBroadleaf' | 'tallBroadleaf' | 'birch';
export const treeVariants: readonly TreeVariant[] = ['tallConifer', 'youngConifer', 'roundBroadleaf', 'tallBroadleaf', 'birch'];

export type RockVariant = 'boulder' | 'flatSlab' | 'rockCluster';
export const rockVariants: readonly RockVariant[] = ['boulder', 'flatSlab', 'rockCluster'];

const placeholderMaterial = new MeshStandardMaterial({ color: 0xc8a04a });

function createPlaceholderModel(width: number, height: number, depth: number): GameModel {
  const geometry = new BoxGeometry(width, height, depth);
  geometry.translate(0, height / 2, 0);
  const object = new Group();
  object.add(new Mesh(geometry, placeholderMaterial));
  return {
    object,
    advanceAnimation: () => undefined,
    dispose: () => geometry.dispose(),
  };
}

function createPlaceholderScenery(height: number): InstancedSceneryModel {
  const geometry = new ConeGeometry(height / 3, height, 6);
  geometry.translate(0, height / 2, 0);
  return { geometry, material: placeholderMaterial, dispose: () => geometry.dispose() };
}

export function createBuildingModel(kind: BuildingKind): GameModel {
  return createPlaceholderModel(0.9, kind === 'smelter' ? 1.6 : 0.8, 0.9);
}

export function createLocomotiveModel(): GameModel {
  return createPlaceholderModel(0.4, 0.45, 0.8);
}

export function createWagonModel(): GameModel {
  return createPlaceholderModel(0.4, 0.35, 0.8);
}

export function createSteamshipModel(): GameModel {
  return createPlaceholderModel(0.5, 0.5, 1.6);
}

export function createWorkerModel(): GameModel {
  return createPlaceholderModel(0.08, 0.22, 0.08);
}

export function createTreeScenery(variant: TreeVariant): InstancedSceneryModel {
  return createPlaceholderScenery(variant === 'tallConifer' ? 0.9 : 0.6);
}

export function createRockScenery(variant: RockVariant): InstancedSceneryModel {
  return createPlaceholderScenery(variant === 'boulder' ? 0.3 : 0.2);
}

export function createIronOreOutcropScenery(): InstancedSceneryModel {
  return createPlaceholderScenery(0.3);
}

export function createCropPatchScenery(): InstancedSceneryModel {
  return createPlaceholderScenery(0.15);
}
