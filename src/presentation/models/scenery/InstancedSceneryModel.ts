// Scenery that appears in hundreds (trees, rocks, ore, crops) is handed to
// the world as one merged geometry and a shared material, so each kind can
// be drawn with a single InstancedMesh.

import type { BufferGeometry, Material } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';

export interface InstancedSceneryModel {
  /** Origin on the ground at the item's centre; front +z; vertex colours carry the palette. */
  readonly geometry: BufferGeometry;
  /** Shared by many scenery models; owned by the library, do not dispose it. */
  readonly material: Material;
  /** Frees the geometry. The shared material stays alive for other scenery. */
  dispose(): void;
}

/** Merges an assembly of scenery parts into one geometry for instancing. */
export function toInstancedScenery(assembly: ModelAssembly, material: Material): InstancedSceneryModel {
  const meshes = assembly.buildMeshes();
  const [mesh] = meshes;
  if (mesh === undefined || meshes.length > 1) throw new Error('Scenery must be built from matte parts only, as one geometry');
  const geometry = mesh.geometry;
  return { geometry, material, dispose: () => geometry.dispose() };
}
