// A spoked wheel: locomotive driving wheels, the mine's winding wheel, a
// paddle wheel's frame. Its axle lies along z unless turned to lie along x.

import type { Color } from 'three';
import type { ModelAssembly, SurfaceFinish } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { createDiscGeometry, createRingGeometry, createRodGeometry } from './basicSolids';

export interface SpokedWheelOptions {
  readonly radius: number;
  readonly spokeCount: number;
  readonly rimThickness: number;
  readonly rimColour: Color;
  readonly hubColour: Color;
  /** Where the wheel's centre sits; the origin by default. */
  readonly centre?: Vec3;
  /** A wheel turned to face sideways (axle along x) instead of along z. */
  readonly axleAlongX?: boolean;
  /** Bare metal by default; painted wheels are matte. */
  readonly rimFinish?: SurfaceFinish;
}

export function addSpokedWheel(assembly: ModelAssembly, wheel: SpokedWheelOptions): void {
  const at = wheel.centre ?? [0, 0, 0];
  const turn = wheel.axleAlongX === true ? Math.PI / 2 : 0;

  const rim = createRingGeometry(wheel.radius - wheel.rimThickness, wheel.rimThickness, 16);
  const rimFinish = wheel.rimFinish ?? 'metal';
  assembly.add(placed(rim, { at, turn: [0, turn, 0] }), wheel.rimColour, rimFinish);

  const spokeRadius = wheel.rimThickness * 0.45;
  for (let spoke = 0; spoke < wheel.spokeCount; spoke += 1) {
    const angle = (spoke / wheel.spokeCount) * Math.PI * 2;
    const reach = wheel.radius - wheel.rimThickness;
    const spokeRod = createRodGeometry([0, 0, 0], [Math.cos(angle) * reach, Math.sin(angle) * reach, 0], spokeRadius, 4);
    assembly.add(placed(spokeRod, { at, turn: [0, turn, 0] }), wheel.rimColour, rimFinish);
  }

  const hub = createDiscGeometry(wheel.radius * 0.22, wheel.rimThickness * 3, 8);
  assembly.add(placed(hub, { at, turn: [0, turn, 0] }), wheel.hubColour, 'metal');
}
