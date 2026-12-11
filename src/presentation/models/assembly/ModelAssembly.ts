// Collects a model's static parts, paints them with vertex colours and merges
// them into one mesh per surface finish. This is what keeps a whole building
// down to a handful of draw calls.

import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MathUtils } from 'three';
import type { Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gaslightMaterial, matteMaterial, metalMaterial } from '../materials';
import { createSeededRandom } from './seededRandom';

/** How a part's surface reacts to light; each finish becomes one draw call. */
export type SurfaceFinish = 'matte' | 'metal' | 'gaslight';

const materialForFinish: Record<SurfaceFinish, Material> = {
  matte: matteMaterial,
  metal: metalMaterial,
  gaslight: gaslightMaterial,
};

export interface ModelAssemblyOptions {
  /**
   * Parts darken towards y = 0 over this height, a cheap stand-in for the
   * soft contact shadow where a building meets the ground. Zero turns it off.
   */
  readonly groundShadeHeight?: number;
  /** How much each facet's shade wanders, so large surfaces look hand-made. */
  readonly facetShadeVariation?: number;
  /** Seed for the facet shade variation. */
  readonly seed?: number;
}

const darkestGroundShade = 0.68;
const defaultFacetShadeVariation = 0.035;

export class ModelAssembly {
  private readonly partsByFinish = new Map<SurfaceFinish, BufferGeometry[]>();
  private readonly groundShadeHeight: number;
  private readonly facetShadeVariation: number;
  private readonly seed: number;

  constructor(options: ModelAssemblyOptions = {}) {
    this.groundShadeHeight = options.groundShadeHeight ?? 0;
    this.facetShadeVariation = options.facetShadeVariation ?? defaultFacetShadeVariation;
    this.seed = options.seed ?? 1;
  }

  /** Adds an already placed part, painted one colour. The assembly takes ownership of the geometry. */
  add(geometry: BufferGeometry, colour: Color, finish: SurfaceFinish = 'matte'): void {
    const part = geometry.index === null ? geometry : geometry.toNonIndexed();
    if (part !== geometry) geometry.dispose();
    keepOnlyPositions(part);
    paintVertices(part, colour);
    const parts = this.partsByFinish.get(finish) ?? [];
    parts.push(part);
    this.partsByFinish.set(finish, parts);
  }

  get isEmpty(): boolean {
    return this.partsByFinish.size === 0;
  }

  /** Merges every part into one mesh per surface finish, casting and receiving shadows. */
  buildMeshes(): Mesh[] {
    const meshes: Mesh[] = [];
    for (const [finish, parts] of this.partsByFinish) {
      const merged = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      this.shadeFacets(merged);
      merged.computeVertexNormals();
      merged.computeBoundingSphere();
      const mesh = new Mesh(merged, materialForFinish[finish]);
      mesh.castShadow = finish !== 'gaslight';
      mesh.receiveShadow = true;
      mesh.name = finish;
      meshes.push(mesh);
    }
    this.partsByFinish.clear();
    return meshes;
  }

  /**
   * Merges every part, whatever its finish, into a single mesh drawn with one
   * material. Moving parts use this to stay one draw call; a furnace glow uses
   * it with a material of its own that flickers independently of other models.
   */
  buildSingleMesh(name: string, material: Material = matteMaterial): Mesh {
    const parts = [...this.partsByFinish.values()].flat();
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    this.shadeFacets(merged);
    merged.computeVertexNormals();
    merged.computeBoundingSphere();
    this.partsByFinish.clear();
    const mesh = new Mesh(merged, material);
    mesh.name = name;
    mesh.castShadow = material !== gaslightMaterial;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** A single mesh in one finish, inside a group that can be moved or turned as a whole. */
  buildSingleMeshGroup(name: string, finish: SurfaceFinish): Group {
    const group = new Group();
    group.name = name;
    group.add(this.buildSingleMesh(name, materialForFinish[finish]));
    return group;
  }

  /** The merged meshes gathered under one group, ready to add to a model. */
  buildGroup(name: string): Group {
    const group = new Group();
    group.name = name;
    for (const mesh of this.buildMeshes()) group.add(mesh);
    return group;
  }

  private shadeFacets(geometry: BufferGeometry): void {
    const positions = geometry.getAttribute('position');
    const colours = geometry.getAttribute('color');
    const random = createSeededRandom(this.seed);
    for (let firstVertex = 0; firstVertex < positions.count; firstVertex += 3) {
      const facetShade = 1 + random.around(this.facetShadeVariation);
      for (let vertex = firstVertex; vertex < firstVertex + 3; vertex += 1) {
        const groundShade = this.groundShadeAt(positions.getY(vertex));
        const shade = facetShade * groundShade;
        colours.setXYZ(vertex, colours.getX(vertex) * shade, colours.getY(vertex) * shade, colours.getZ(vertex) * shade);
      }
    }
  }

  private groundShadeAt(height: number): number {
    if (this.groundShadeHeight <= 0) return 1;
    const closeness = MathUtils.smoothstep(height, 0, this.groundShadeHeight);
    return MathUtils.lerp(darkestGroundShade, 1, closeness);
  }
}

/** Merging needs every part to carry the same attributes; normals are recomputed after merging. */
function keepOnlyPositions(geometry: BufferGeometry): void {
  for (const attributeName of Object.keys(geometry.attributes)) {
    if (attributeName !== 'position') geometry.deleteAttribute(attributeName);
  }
  geometry.clearGroups();
}

function paintVertices(geometry: BufferGeometry, colour: Color): void {
  const vertexCount = geometry.getAttribute('position').count;
  const colours = new Float32Array(vertexCount * 3);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    colours[vertex * 3] = colour.r;
    colours[vertex * 3 + 1] = colour.g;
    colours[vertex * 3 + 2] = colour.b;
  }
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
}

/** A fresh copy of a palette colour, lightened or darkened by a factor. */
export function shadeOf(colour: Color, factor: number): Color {
  return colour.clone().multiplyScalar(factor);
}

/** A fresh mix of two palette colours. */
export function mixOf(colour: Color, otherColour: Color, amountOfOther: number): Color {
  return colour.clone().lerp(otherColour, amountOfOther);
}
