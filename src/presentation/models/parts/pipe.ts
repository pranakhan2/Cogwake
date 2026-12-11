// A run of pipe through a list of points, with a brass flange at every bend.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBallGeometry, createRodGeometry } from './basicSolids';

export interface PipeOptions {
  readonly through: readonly Vec3[];
  readonly radius: number;
  readonly colour?: Color;
}

export function addPipe(assembly: ModelAssembly, pipe: PipeOptions): void {
  const colour = pipe.colour ?? palette.copper;
  for (let index = 1; index < pipe.through.length; index += 1) {
    const from = pipe.through[index - 1];
    const to = pipe.through[index];
    if (from === undefined || to === undefined) continue;
    assembly.add(createRodGeometry(from, to, pipe.radius, 6), colour, 'metal');
  }
  for (const joint of pipe.through) {
    assembly.add(placed(createBallGeometry(pipe.radius * 1.45, 0), { at: joint }), palette.brass, 'metal');
  }
}
