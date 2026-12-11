// A ring of soft dust puffs that billows out from a building's footprint as
// it settles onto the ground after being placed. Every puff of every burst
// is an instance of one faceted ball, so all bursts together are one draw call.

import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';

const puffsPerBurst = 14;
const greatestBurstsAtOnce = 6;
const burstSeconds = 1.1;
/** Puffs start at the footprint's edge and drift out and up. */
const startRadiusTiles = 0.42;
const driftOutTiles = 0.32;
const riseTiles = 0.1;
const largestPuffRadiusTiles = 0.075;
const dustColour = new Color('#d9c9a3');

interface Burst {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  ageSeconds: number;
}

export class DustPuffs {
  readonly mesh: InstancedMesh;
  private readonly geometry = new IcosahedronGeometry(1, 1);
  private readonly material = new MeshStandardMaterial({ color: dustColour, roughness: 1, transparent: true, opacity: 0.75, depthWrite: false, flatShading: true });
  private readonly bursts: Burst[] = [];
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly noTurn = new Quaternion();

  constructor() {
    this.mesh = new InstancedMesh(this.geometry, this.material, puffsPerBurst * greatestBurstsAtOnce);
    this.mesh.name = 'dust puffs';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  /** Starts a burst around a footprint centred at this point on the ground. */
  burstAt(x: number, y: number, z: number): void {
    if (this.bursts.length >= greatestBurstsAtOnce) {
      this.bursts.shift();
    }
    this.bursts.push({ x, y, z, ageSeconds: 0 });
  }

  advance(deltaSeconds: number): void {
    let shown = 0;
    for (const burst of this.bursts) {
      burst.ageSeconds += deltaSeconds;
      const progress = Math.min(burst.ageSeconds / burstSeconds, 1);
      // Out fast, then drifting; swelling, then thinning away.
      const spread = 1 - (1 - progress) ** 3;
      const size = largestPuffRadiusTiles * Math.sin(Math.PI * Math.sqrt(progress));
      for (let puff = 0; puff < puffsPerBurst; puff += 1) {
        const angle = (puff / puffsPerBurst) * Math.PI * 2 + (puff % 2) * 0.2;
        const reach = startRadiusTiles + driftOutTiles * spread * (0.8 + 0.4 * ((puff * 7) % 5) / 5);
        this.position.set(burst.x + Math.cos(angle) * reach, burst.y + riseTiles * spread + size * 0.5, burst.z + Math.sin(angle) * reach);
        const puffSize = size * (0.75 + 0.5 * ((puff * 3) % 4) / 4);
        this.matrix.compose(this.position, this.noTurn, this.scale.set(puffSize, puffSize * 0.8, puffSize));
        this.mesh.setMatrixAt(shown, this.matrix);
        shown += 1;
      }
    }
    while (this.bursts.length > 0 && (this.bursts[0]?.ageSeconds ?? 0) >= burstSeconds) {
      this.bursts.shift();
    }
    this.mesh.count = shown;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
