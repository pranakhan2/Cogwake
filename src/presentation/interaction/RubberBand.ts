// The dashed line stretched from a station (or harbour) to the pointer while
// laying a line or charting a sea route. It drapes over the ground and shows
// through hills, brass while searching and patina teal once it reaches a
// station or harbour it can connect to.

import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';

const segmentCount = 48;
const bandWidthTiles = 0.11;
const heightAboveGround = 0.08;
const searchingColour = new Color('#e6c878');
const connectingColour = new Color('#5fd6c8');

export class RubberBand {
  private readonly geometry = new BufferGeometry();
  private readonly material = new MeshBasicMaterial({ color: searchingColour, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
  private readonly mesh: Mesh;
  private readonly positions = new Float32Array(segmentCount * 4 * 3);
  private readonly positionAttribute = new BufferAttribute(this.positions, 3);

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {
    this.geometry.setAttribute('position', this.positionAttribute);
    this.geometry.setIndex(dashIndices());
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Stretches the band between two ground points; `reachesTarget` turns it teal. */
  show(from: Vector3, to: Vector3, reachesTarget: boolean): void {
    const across = new Vector3(-(to.z - from.z), 0, to.x - from.x).normalize().multiplyScalar(bandWidthTiles / 2);
    for (let segment = 0; segment < segmentCount; segment += 1) {
      // Each dash covers the first two thirds of its segment; the gaps make it read as a plan, not as track.
      const dashStart = from.clone().lerp(to, segment / segmentCount);
      const dashEnd = from.clone().lerp(to, (segment + 0.66) / segmentCount);
      this.writeCorner(segment * 4, dashStart.clone().sub(across));
      this.writeCorner(segment * 4 + 1, dashStart.clone().add(across));
      this.writeCorner(segment * 4 + 2, dashEnd.clone().add(across));
      this.writeCorner(segment * 4 + 3, dashEnd.clone().sub(across));
    }
    this.positionAttribute.needsUpdate = true;
    this.material.color.copy(reachesTarget ? connectingColour : searchingColour);
    this.mesh.visible = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }

  private writeCorner(vertexIndex: number, point: Vector3): void {
    this.positions[vertexIndex * 3] = point.x;
    this.positions[vertexIndex * 3 + 1] = Math.max(this.groundHeightAt(point.x, point.z), 0) + heightAboveGround;
    this.positions[vertexIndex * 3 + 2] = point.z;
  }
}

function dashIndices(): BufferAttribute {
  const indices = new Uint16Array(segmentCount * 6);
  for (let segment = 0; segment < segmentCount; segment += 1) {
    const first = segment * 4;
    indices.set([first, first + 1, first + 2, first, first + 2, first + 3], segment * 6);
  }
  return new BufferAttribute(indices, 1);
}
