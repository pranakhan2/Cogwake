// A street gas lamp: an iron post with a brass lantern that glows.

import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createColumnGeometry } from './basicSolids';

export function addGasLamp(assembly: ModelAssembly, at: Vec3, height: number): void {
  const [x, y, z] = at;
  const postRadius = height * 0.035;
  assembly.add(placed(createColumnGeometry(postRadius * 2.2, height * 0.08, postRadius * 1.6, 6), { at: [x, y, z] }), palette.ironDark, 'metal');
  assembly.add(placed(createColumnGeometry(postRadius, height * 0.82, postRadius * 0.8, 6), { at: [x, y, z] }), palette.ironDark, 'metal');

  const lanternSize = height * 0.16;
  const lanternBase = y + height * 0.8;
  assembly.add(placed(createBevelledBoxGeometry({ width: lanternSize, height: lanternSize, depth: lanternSize }, lanternSize * 0.15), { at: [x, lanternBase, z], scale: [0.8, 1, 0.8] }), palette.gaslight, 'gaslight');
  assembly.add(placed(createColumnGeometry(lanternSize * 0.72, lanternSize * 0.45, 0.002, 4), { at: [x, lanternBase + lanternSize, z], turn: [0, Math.PI / 4, 0] }), palette.brass, 'metal');
  assembly.add(placed(createColumnGeometry(lanternSize * 0.4, lanternSize * 0.12, lanternSize * 0.5, 4), { at: [x, lanternBase - lanternSize * 0.1, z], turn: [0, Math.PI / 4, 0] }), palette.brass, 'metal');
}
