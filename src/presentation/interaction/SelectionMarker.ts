// A soft, gently pulsing brass ring on the ground under whatever is selected,
// so the player can see what the inspection panel is talking about. It
// follows moving things (trains, ships, workers) as they go.

import { Mesh, MeshBasicMaterial, RingGeometry, Vector3, type Object3D } from 'three';

const ringColour = 0xffd27a;
const pulsesPerSecond = 1.2;
/** Ring radius around a building, a vehicle and a worker, in tiles. */
const radiusByKind = { building: 0.62, train: 0.55, ship: 0.95, worker: 0.2 } as const;
export type MarkedKind = keyof typeof radiusByKind;

export class SelectionMarker {
  private readonly geometry = new RingGeometry(0.86, 1, 48);
  private readonly material = new MeshBasicMaterial({ color: ringColour, transparent: true, opacity: 0.8, depthWrite: false });
  private readonly ring = new Mesh(this.geometry, this.material);
  private elapsedSeconds = 0;

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {
    this.geometry.rotateX(-Math.PI / 2);
    this.ring.visible = false;
    this.ring.renderOrder = 9;
    this.ring.name = 'selection marker';
    parent.add(this.ring);
  }

  /** Rings `target` (or hides the ring for null), sized for the kind of thing it is. */
  follow(target: Object3D | null, kind: MarkedKind, deltaSeconds: number): void {
    this.ring.visible = target !== null;
    if (target === null) {
      return;
    }
    this.elapsedSeconds += deltaSeconds;
    const position = target.getWorldPosition(new Vector3());
    const pulse = 1 + 0.06 * Math.sin(this.elapsedSeconds * pulsesPerSecond * Math.PI * 2);
    this.ring.scale.setScalar(radiusByKind[kind] * pulse);
    this.ring.position.set(position.x, Math.max(this.groundHeightAt(position.x, position.z), 0) + 0.03, position.z);
  }

  dispose(): void {
    this.ring.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
