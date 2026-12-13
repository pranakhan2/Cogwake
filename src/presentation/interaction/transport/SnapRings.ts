// Rings floating just over the ground where a planned route snaps onto
// what is there (the track a side loop leaves and rejoins, the tile that
// closes the first loop, road it joins) and where it crosses a road or
// bridges water, plus a white ring on the tile the drag started from. They
// pulse gently and show through hills, so the player sees the magnet at work.

import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, type Object3D } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { RouteNoteKind } from './transportTools';

export type SnapRingKind = RouteNoteKind | 'start';

const ringColours: Readonly<Record<SnapRingKind, Color>> = {
  start: new Color('#fff6e0'),
  leavesTrack: new Color('#5fd6c8'),
  rejoinsTrack: new Color('#5fd6c8'),
  closesLoop: new Color('#7dffb0'),
  joinsRoad: new Color('#5fd6c8'),
  levelCrossing: new Color('#ffd23a'),
  bridge: new Color('#ffd23a'),
};
/** Snaps get the big ring; things passed on the way a smaller one. */
const ringRadiusTiles: Readonly<Record<SnapRingKind, number>> = {
  start: 0.42,
  leavesTrack: 0.55,
  rejoinsTrack: 0.55,
  closesLoop: 0.6,
  joinsRoad: 0.55,
  levelCrossing: 0.38,
  bridge: 0.38,
};
const ringWidthTiles = 0.09;
const heightAboveGround = 0.18;
const pulsesPerSecond = 1.4;

export interface SnapRing {
  readonly kind: SnapRingKind;
  readonly tile: TileCoordinate;
}

export class SnapRings {
  private readonly group = new Group();
  private readonly geometry = new RingGeometry(1 - ringWidthTiles, 1, 40);
  private readonly materials = new Map<SnapRingKind, MeshBasicMaterial>();
  private seconds = 0;

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {
    this.group.name = 'snap rings';
    parent.add(this.group);
    this.geometry.rotateX(-Math.PI / 2);
  }

  show(rings: readonly SnapRing[]): void {
    this.group.clear();
    for (const ring of rings) {
      const mesh = new Mesh(this.geometry, this.materialFor(ring.kind));
      const radius = ringRadiusTiles[ring.kind];
      mesh.scale.set(radius, 1, radius);
      mesh.position.set(ring.tile.column, Math.max(this.groundHeightAt(ring.tile.column, ring.tile.row), 0) + heightAboveGround, ring.tile.row);
      mesh.renderOrder = 13;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  advance(deltaSeconds: number): void {
    this.seconds += deltaSeconds;
    const opacity = 0.75 + 0.2 * Math.sin(this.seconds * pulsesPerSecond * Math.PI * 2);
    for (const material of this.materials.values()) {
      material.opacity = opacity;
    }
  }

  clear(): void {
    this.group.clear();
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.geometry.dispose();
    for (const material of this.materials.values()) {
      material.dispose();
    }
  }

  private materialFor(kind: SnapRingKind): MeshBasicMaterial {
    let material = this.materials.get(kind);
    if (material === undefined) {
      material = new MeshBasicMaterial({ color: ringColours[kind], transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: DoubleSide });
      this.materials.set(kind, material);
    }
    return material;
  }
}
