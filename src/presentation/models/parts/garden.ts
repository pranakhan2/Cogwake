// Garden touches around homes and farms: soft shrubs and picket fences.

import { palette } from '../materials';
import { mixOf } from '../assembly/ModelAssembly';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createLumpyBallGeometry } from './lumpyBall';

/** A rounded shrub of two or three overlapping leafy lumps. */
export function addShrub(assembly: ModelAssembly, at: Vec3, size: number, seed: number): void {
  const [x, y, z] = at;
  const leafColour = mixOf(palette.forest, palette.foliageLight, (seed % 5) / 5);
  assembly.add(placed(createLumpyBallGeometry({ radius: size, lumpiness: 0.18, seed, detail: 0 }), { at: [x, y + size * 0.7, z], scale: [1, 0.85, 1] }), leafColour);
  assembly.add(placed(createLumpyBallGeometry({ radius: size * 0.7, lumpiness: 0.2, seed: seed + 1, detail: 0 }), { at: [x + size * 0.6, y + size * 0.55, z + size * 0.2] }), mixOf(leafColour, palette.foliageLight, 0.25));
}

export interface PicketFenceOptions {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly height?: number;
}

/** A low cream picket fence along a straight line. */
export function addPicketFence(assembly: ModelAssembly, fence: PicketFenceOptions): void {
  const height = fence.height ?? 0.06;
  const [fromX, fromY, fromZ] = fence.from;
  const [toX, toY, toZ] = fence.to;
  const length = Math.hypot(toX - fromX, toZ - fromZ);
  const heading = Math.atan2(toX - fromX, toZ - fromZ) - Math.PI / 2;
  const middle: Vec3 = [(fromX + toX) / 2, (fromY + toY) / 2, (fromZ + toZ) / 2];
  const pickets = Math.max(2, Math.round(length / 0.035));
  for (let picket = 0; picket <= pickets; picket += 1) {
    const share = picket / pickets;
    const at: Vec3 = [fromX + (toX - fromX) * share, fromY, fromZ + (toZ - fromZ) * share];
    assembly.add(placed(createBevelledBoxGeometry({ width: 0.012, height, depth: 0.008 }, 0.003), { at, turn: [0, heading, 0] }), palette.cream);
  }
  const rail = createBevelledBoxGeometry({ width: length, height: 0.01, depth: 0.006 }, 0.002);
  assembly.add(placed(rail, { at: [middle[0], middle[1] + height * 0.55, middle[2]], turn: [0, heading, 0] }), palette.cream);
}
