// Development only: every model the viewer can show, by name, grouped into
// the rows of the line-up.

import { InstancedMesh, Matrix4, Quaternion, Vector3, Euler } from 'three';
import type { Object3D } from 'three';
import { buildingKinds } from '../../../game-data/buildings';
import {
  createBuildingModel,
  createCropFieldScenery,
  createPlantScenery,
  createShoreScenery,
  cropVariants,
  plantVariants,
  shoreVariants,
  createClayOutcropScenery,
  createCopperOutcropScenery,
  createAetherOutcropScenery,
  createCoalOutcropScenery, createIronOreOutcropScenery,
  createLocomotiveModel,
  createRockScenery,
  createAirshipModel,
  createSteamshipModel,
  createSteelLocomotiveModel,
  createTreeScenery,
  createWagonModel,
  createPassengerCarriageModel,
  createWorkerModel,
  rockVariants,
  treeVariants,
} from '../index';
import type { GameModel, InstancedSceneryModel } from '../index';

export interface ShowcaseEntry {
  readonly name: string;
  readonly row: 'buildings' | 'vehicles' | 'scenery';
  /** How much room the entry needs in the line-up, in tiles. */
  readonly width: number;
  /** Stands in water (the steamship), so the viewer puts a pool under it. */
  readonly floats?: boolean;
  create(): GameModel;
}

export const showcaseEntries: readonly ShowcaseEntry[] = [
  ...buildingKinds.map((kind): ShowcaseEntry => ({ name: kind, row: 'buildings', width: 1.25, create: () => createBuildingModel(kind) })),
  { name: 'locomotive', row: 'vehicles', width: 1.1, create: createLocomotiveModel },
  { name: 'steel locomotive', row: 'vehicles', width: 1.1, create: createSteelLocomotiveModel },
  { name: 'wagon', row: 'vehicles', width: 1.1, create: createWagonModel },
  { name: 'passenger carriage', row: 'vehicles', width: 1.1, create: createPassengerCarriageModel },
  { name: 'airship', row: 'vehicles', width: 2.4, create: createAirshipModel },
  { name: 'steamship', row: 'vehicles', width: 2.2, floats: true, create: createSteamshipModel },
  { name: 'worker', row: 'vehicles', width: 0.6, create: createWorkerModel },
  ...treeVariants.map((variant): ShowcaseEntry => ({ name: variant, row: 'scenery', width: 0.9, create: () => showSceneryCluster(createTreeScenery(variant), 3) })),
  ...rockVariants.map((variant): ShowcaseEntry => ({ name: variant, row: 'scenery', width: 0.8, create: () => showSceneryCluster(createRockScenery(variant), 3) })),
  { name: 'coalOutcrop', row: 'scenery', width: 0.8, create: () => showSceneryCluster(createCoalOutcropScenery(), 2) },
  { name: 'clayOutcrop', row: 'scenery', width: 0.8, create: () => showSceneryCluster(createClayOutcropScenery(), 2) },
  { name: 'copperOutcrop', row: 'scenery', width: 0.8, create: () => showSceneryCluster(createCopperOutcropScenery(), 2) },
  { name: 'aetherOutcrop', row: 'scenery', width: 0.8, create: () => showSceneryCluster(createAetherOutcropScenery(), 2) },
  { name: 'ironOreOutcrop', row: 'scenery', width: 0.8, create: () => showSceneryCluster(createIronOreOutcropScenery(), 2) },
  ...cropVariants.map((variant): ShowcaseEntry => ({ name: variant, row: 'scenery', width: 1.1, create: () => showSceneryCluster(createCropFieldScenery(variant), 1) })),
  ...plantVariants.map((variant): ShowcaseEntry => ({ name: variant, row: 'scenery', width: 0.5, create: () => showSceneryCluster(createPlantScenery(variant), 3) })),
  ...shoreVariants.map((variant): ShowcaseEntry => ({ name: variant, row: 'scenery', width: 0.5, create: () => showSceneryCluster(createShoreScenery(variant), 2) })),
];

/** Draws scenery the way the world will: as an instanced mesh, here with a few scaled, turned copies. */
function showSceneryCluster(scenery: InstancedSceneryModel, copies: number): GameModel {
  const mesh = new InstancedMesh(scenery.geometry, scenery.material, copies);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const matrix = new Matrix4();
  for (let copy = 0; copy < copies; copy += 1) {
    const angle = (copy / copies) * Math.PI * 2 + 0.6;
    const distance = copies === 1 ? 0 : copies === 4 ? 0.23 : 0.2;
    const position = new Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
    const scale = 0.8 + 0.25 * ((copy * 0.618) % 1);
    matrix.compose(position, new Quaternion().setFromEuler(new Euler(0, copy * 2.1, 0)), new Vector3(scale, scale, scale));
    mesh.setMatrixAt(copy, matrix);
  }
  const object: Object3D = mesh;
  return {
    object,
    advanceAnimation: () => undefined,
    dispose: () => {
      mesh.dispose();
      scenery.dispose();
    },
  };
}
