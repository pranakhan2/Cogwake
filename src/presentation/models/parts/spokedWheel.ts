// A spoked wheel: locomotive driving wheels, the mine's winding wheel, a
// paddle wheel's frame. Its axle lies along z and it is centred on the origin.

import type { Color } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { createDiscGeometry, createRingGeometry, createRodGeometry } from './basicSolids';

export interface SpokedWheelOptions {
  readonly radius: number;
  readonly spokeCount: number;
  readonly rimThickness: number;
  readonly rimColour: Color;
  readonly hubColour: Color;
  /** Where the wheel's centre sits, as an offset along its axle. */
  readonly offsetAlongAxle?: number;
  /** A wheel turned to face sideways (axle along x) instead of along z. */
  readonly axleAlongX?: boolean;
}

export function addSpokedWheel(assembly: ModelAssembly, wheel: SpokedWheelOptions): void {
  const offset = wheel.offsetAlongAxle ?? 0;
  const turn = wheel.axleAlongX === true ? Math.PI / 2 : 0;
  const position = (along: number): [number, number, number] => (wheel.axleAlongX === true ? [along, 0, 0] : [0, 0, along]);

  const rim = createRingGeometry(wheel.radius - wheel.rimThickness, wheel.rimThickness, 16);
  assembly.add(placed(rim, { at: position(offset), turn: [0, turn, 0] }), wheel.rimColour, 'metal');

  const spokeRadius = wheel.rimThickness * 0.45;
  for (let spoke = 0; spoke < wheel.spokeCount; spoke += 1) {
    const angle = (spoke / wheel.spokeCount) * Math.PI * 2;
    const reach = wheel.radius - wheel.rimThickness;
    const spokeRod = createRodGeometry([0, 0, 0], [Math.cos(angle) * reach, Math.sin(angle) * reach, 0], spokeRadius, 4);
    assembly.add(placed(spokeRod, { at: position(offset), turn: [0, turn, 0] }), wheel.rimColour, 'metal');
  }

  const hub = createDiscGeometry(wheel.radius * 0.22, wheel.rimThickness * 3, 8);
  assembly.add(placed(hub, { at: position(offset), turn: [0, turn, 0] }), wheel.hubColour, 'metal');
}

/** A spoked wheel built on its own, for a part that turns. */
export function createSpokedWheelAssembly(wheel: SpokedWheelOptions): ModelAssembly {
  const assembly = new ModelAssembly();
  addSpokedWheel(assembly, wheel);
  return assembly;
}
