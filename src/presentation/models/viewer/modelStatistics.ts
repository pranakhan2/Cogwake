// Development only: counts what each model costs to draw, so the viewer can
// report triangles and draw calls per model against the performance budget.

import { InstancedMesh, Mesh } from 'three';
import type { Object3D } from 'three';

export interface ModelStatistics {
  readonly name: string;
  /** Meshes drawn per frame, not counting shadow passes. */
  readonly drawCalls: number;
  /** Triangles of one copy (for instanced scenery: one instance). */
  readonly triangles: number;
}

export function measureModel(name: string, object: Object3D): ModelStatistics {
  let drawCalls = 0;
  let triangles = 0;
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    drawCalls += 1;
    const geometry = child.geometry;
    const vertexCount = geometry.index === null ? geometry.getAttribute('position').count : geometry.index.count;
    const copies = child instanceof InstancedMesh && child.name === 'smoke' ? child.count : 1;
    triangles += (vertexCount / 3) * copies;
  });
  return { name, drawCalls, triangles: Math.round(triangles) };
}
