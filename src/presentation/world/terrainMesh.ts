// The ground as one smooth mesh, built from the ground field's samples with
// their blended colours. Its material adds fine colour mottling per pixel and
// paints roads, tile markings and the height guide straight onto the ground
// (see GroundOverlay), so they follow every bump and can never flicker
// against it. When the ground is graded under new track, roads or buildings,
// the mesh is brought up to date in place.

import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import type { GroundField } from './GroundField';
import { forEachSample } from './groundSampleGrid';
import { GroundOverlay } from './GroundOverlay';
import { computeGroundColours, recolourSamples } from './terrainColours';

export interface Terrain {
  readonly mesh: Mesh;
  readonly overlay: GroundOverlay;
  /** Re-reads the heights of these samples from the field, and recolours around them. */
  refreshSamples(changedIndices: readonly number[]): void;
  dispose(): void;
}

export function createTerrain(field: GroundField, seed: number, mapWidthTiles: number, mapHeightTiles: number): Terrain {
  const geometry = buildTerrainGeometry(field, seed);
  const overlay = new GroundOverlay(mapWidthTiles, mapHeightTiles);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  material.onBeforeCompile = (shader) => overlay.patchGroundShader(shader);
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return {
    mesh,
    overlay,
    refreshSamples: (changedIndices) => refreshSamples(field, seed, geometry, changedIndices),
    dispose: () => {
      geometry.dispose();
      material.dispose();
      overlay.dispose();
    },
  };
}

function buildTerrainGeometry(field: GroundField, seed: number): BufferGeometry {
  const { grid } = field;
  const positions = new Float32Array(field.heights.length * 3);
  forEachSample(grid, (index, x, z) => {
    positions[index * 3] = x;
    positions[index * 3 + 1] = field.heights[index] ?? 0;
    positions[index * 3 + 2] = z;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(computeGroundColours(field, seed), 3));
  geometry.setIndex(gridTriangleIndices(grid.columnCount, grid.rowCount));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function refreshSamples(field: GroundField, seed: number, geometry: BufferGeometry, changedIndices: readonly number[]): void {
  if (changedIndices.length === 0) {
    return;
  }
  const positions = geometry.getAttribute('position');
  const colours = geometry.getAttribute('color');
  for (const index of changedIndices) {
    positions.setY(index, field.heights[index] ?? 0);
  }
  recolourSamples(field, seed, changedIndices, colours.array as Float32Array);
  positions.needsUpdate = true;
  colours.needsUpdate = true;
  geometry.computeVertexNormals();
}

/**
 * Two triangles per grid cell. The diagonal alternates in a checkerboard so
 * slopes do not all lean the same way, which would read as a visible grain.
 */
function gridTriangleIndices(columnCount: number, rowCount: number): BufferAttribute {
  const cellCount = (columnCount - 1) * (rowCount - 1);
  const indices = columnCount * rowCount > 65535 ? new Uint32Array(cellCount * 6) : new Uint16Array(cellCount * 6);
  let cursor = 0;
  for (let row = 0; row < rowCount - 1; row += 1) {
    for (let column = 0; column < columnCount - 1; column += 1) {
      const northWest = row * columnCount + column;
      const northEast = northWest + 1;
      const southWest = northWest + columnCount;
      const southEast = southWest + 1;
      const corners = (row + column) % 2 === 0
        ? [northWest, southWest, northEast, northEast, southWest, southEast]
        : [northWest, southWest, southEast, northWest, southEast, northEast];
      for (const corner of corners) {
        indices[cursor] = corner;
        cursor += 1;
      }
    }
  }
  return new BufferAttribute(indices, 1);
}
