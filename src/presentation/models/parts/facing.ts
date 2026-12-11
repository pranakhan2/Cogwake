// Which way a wall-mounted part (window, door, porthole, sign) looks out.
// Parts are built facing +z and turned to their wall.

import type { Vec3 } from '../assembly/placement';

export type WallFacing = 'front' | 'back' | 'left' | 'right';

const turnAboutYForFacing: Record<WallFacing, number> = {
  front: 0,
  right: Math.PI / 2,
  back: Math.PI,
  left: -Math.PI / 2,
};

export function turnTowards(facing: WallFacing): Vec3 {
  return [0, turnAboutYForFacing[facing], 0];
}

/**
 * A point near a wall-mounted part, given relative to the part as seen when
 * facing it: `sideways` to the viewer's right, `up`, and `outwards` from the wall.
 */
export function pointOnWall(origin: Vec3, facing: WallFacing, sideways: number, up: number, outwards: number): Vec3 {
  const angle = turnAboutYForFacing[facing];
  const [x, y, z] = origin;
  return [x + sideways * Math.cos(angle) + outwards * Math.sin(angle), y + up, z - sideways * Math.sin(angle) + outwards * Math.cos(angle)];
}
