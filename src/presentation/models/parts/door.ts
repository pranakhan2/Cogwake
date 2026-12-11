// A plank door in a stone surround with brass hinges and handle.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createBallGeometry } from './basicSolids';
import { pointOnWall, turnTowards } from './facing';
import type { WallFacing } from './facing';

export interface DoorOptions {
  /** Middle of the door's threshold, on the wall's outer surface. */
  readonly at: Vec3;
  readonly facing: WallFacing;
  readonly width: number;
  readonly height: number;
  readonly colour?: Color;
}

export function addDoor(assembly: ModelAssembly, door: DoorOptions): void {
  const turn = turnTowards(door.facing);
  const onWall = (sideways: number, up: number, outwards: number): Vec3 => pointOnWall(door.at, door.facing, sideways, up, outwards);
  const surround = 0.016;

  const frame = createBevelledBoxGeometry({ width: door.width + surround * 2, height: door.height + surround, depth: 0.02 }, 0.005);
  assembly.add(placed(frame, { at: onWall(0, 0, 0.002), turn }), palette.stoneLight);
  const leaf = createBevelledBoxGeometry({ width: door.width, height: door.height, depth: 0.02 }, 0.004);
  assembly.add(placed(leaf, { at: onWall(0, 0, 0.01), turn }), door.colour ?? palette.timberDark);

  for (const hingeHeight of [0.25, 0.75]) {
    const hinge = createBevelledBoxGeometry({ width: door.width * 0.55, height: 0.008, depth: 0.006 }, 0.002);
    assembly.add(placed(hinge, { at: onWall(-door.width * 0.2, door.height * hingeHeight, 0.021), turn }), palette.brass, 'metal');
  }
  assembly.add(placed(createBallGeometry(0.008, 0), { at: onWall(door.width * 0.32, door.height * 0.48, 0.024) }), palette.brassLight, 'metal');
}
