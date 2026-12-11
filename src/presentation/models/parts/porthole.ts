// A round porthole window: a thick brass ring, optionally studded with
// rivets, around a pane glowing with gaslight.

import { OctahedronGeometry } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createDiscGeometry, createRingGeometry } from './basicSolids';
import { pointOnWall, turnTowards } from './facing';
import type { WallFacing } from './facing';

export interface PortholeOptions {
  /** Centre of the porthole on the wall's outer surface. */
  readonly at: Vec3;
  readonly facing: WallFacing;
  readonly radius: number;
  readonly hasRivets?: boolean;
}

const rivetsPerPorthole = 6;

export function addPorthole(assembly: ModelAssembly, porthole: PortholeOptions): void {
  const turn = turnTowards(porthole.facing);
  const onWall = (sideways: number, up: number, outwards: number): Vec3 => pointOnWall(porthole.at, porthole.facing, sideways, up, outwards);
  const ringThickness = porthole.radius * 0.22;

  const pane = createDiscGeometry(porthole.radius, 0.01, 10);
  assembly.add(placed(pane, { at: onWall(0, 0, 0.002), turn }), palette.gaslight, 'gaslight');
  const ring = createRingGeometry(porthole.radius, ringThickness, 10);
  assembly.add(placed(ring, { at: onWall(0, 0, ringThickness * 0.4), turn }), palette.brass, 'metal');

  if (porthole.hasRivets !== true) return;
  for (let rivet = 0; rivet < rivetsPerPorthole; rivet += 1) {
    const around = (rivet / rivetsPerPorthole) * Math.PI * 2;
    const reach = porthole.radius + ringThickness * 2.2;
    const rivetAt = onWall(Math.cos(around) * reach, Math.sin(around) * reach, 0.003);
    assembly.add(placed(new OctahedronGeometry(ringThickness * 0.6), { at: rivetAt }), palette.brassLight, 'metal');
  }
}
