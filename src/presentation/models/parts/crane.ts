// A steam crane: a riveted iron pedestal carrying a turning cab with a
// brass gear housing and a latticed jib, a hook line and a hanging load.
// The turning part is built separately so it can slew.

import { Group } from 'three';
import type { Color } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createColumnGeometry, createDiscGeometry, createRodGeometry } from './basicSolids';
import { addCrate } from './cargo';
import { addGableRoof } from './gableRoof';
import { addPorthole } from './porthole';

export interface CraneOptions {
  /** Foot of the pedestal. */
  readonly at: Vec3;
  readonly pedestalHeight: number;
  /** Horizontal reach of the jib, pointing along +z before slewing. */
  readonly reach: number;
  readonly jibRise: number;
  readonly cabColour?: Color;
}

export interface Crane {
  /** The part that turns about y. */
  readonly slewingPart: Group;
}

/** Adds the fixed pedestal to the assembly and returns the slewing cab and jib. */
export function addCrane(assembly: ModelAssembly, crane: CraneOptions): Crane {
  const [x, y, z] = crane.at;
  assembly.add(placed(createColumnGeometry(0.075, 0.04, 0.065, 8), { at: [x, y, z] }), palette.ironDark);
  assembly.add(placed(createColumnGeometry(0.045, crane.pedestalHeight, 0.035, 8), { at: [x, y, z] }), palette.iron);
  assembly.add(placed(createColumnGeometry(0.06, 0.02, 0.06, 10), { at: [x, y + crane.pedestalHeight - 0.02, z] }), palette.brass, 'metal');

  const slewingPart = buildCabAndJib(crane).buildSingleMeshGroup('crane', 'matte');
  slewingPart.position.set(x, y + crane.pedestalHeight, z);
  return { slewingPart };
}

function buildCabAndJib(crane: CraneOptions): ModelAssembly {
  const cab = new ModelAssembly({ seed: 21 });
  const cabWidth = 0.12;
  const cabDepth = 0.14;
  const cabHeight = 0.12;
  cab.add(placed(createBevelledBoxGeometry({ width: cabWidth, height: cabHeight, depth: cabDepth }, 0.012), { at: [0, 0, -0.03] }), crane.cabColour ?? palette.patinaTeal);
  addGableRoof(cab, {
    centreX: 0,
    centreZ: -0.03,
    eavesHeight: cabHeight,
    length: cabDepth,
    span: cabWidth,
    rise: 0.04,
    overhang: 0.015,
    roofColour: palette.copper,
    gableColour: crane.cabColour ?? palette.patinaTeal,
    ridgeRunsFrontToBack: true,
    thickness: 0.015,
  });
  // Counterweight at the back and the winding drum on the side.
  cab.add(placed(createBevelledBoxGeometry({ width: 0.1, height: 0.06, depth: 0.05 }, 0.01), { at: [0, 0.01, -0.12] }), palette.ironDark);
  cab.add(placed(createDiscGeometry(0.035, 0.03, 10), { at: [cabWidth / 2 + 0.015, 0.05, -0.02], turn: [0, Math.PI / 2, 0] }), palette.brass, 'metal');
  cab.add(placed(createColumnGeometry(0.012, 0.08, 0.01, 6), { at: [-0.03, cabHeight + 0.01, -0.08] }), palette.ironDark);
  addPorthole(cab, { at: [-cabWidth / 2, cabHeight * 0.6, -0.03], facing: 'left', radius: 0.022 });
  addPorthole(cab, { at: [cabWidth / 2 + 0.002, cabHeight * 0.75, -0.06], facing: 'right', radius: 0.018 });

  addLatticeJib(cab, crane);
  const tip: Vec3 = [0, 0.06 + crane.jibRise, crane.reach];
  const hookHeight = -crane.pedestalHeight * 0.35;
  cab.add(createRodGeometry(tip, [0, hookHeight + 0.09, crane.reach], 0.004, 4), palette.ironDark);
  addCrate(cab, [0, hookHeight, crane.reach], 0.08, 0.4);
  return cab;
}

function addLatticeJib(cab: ModelAssembly, crane: CraneOptions): void {
  const foot = 0.04;
  const tip: Vec3 = [0, 0.06 + crane.jibRise, crane.reach];
  for (const side of [-1, 1]) {
    cab.add(createRodGeometry([side * 0.035, foot, 0.04], [side * 0.008, tip[1], tip[2]], 0.009, 5), palette.iron);
    cab.add(createRodGeometry([side * 0.035, foot + 0.07, -0.02], [side * 0.008, tip[1] + 0.01, tip[2]], 0.005, 4), palette.ironDark);
  }
  const braceCount = 4;
  for (let brace = 1; brace <= braceCount; brace += 1) {
    const share = brace / (braceCount + 1);
    const along: Vec3 = [0, foot + (tip[1] - foot) * share, 0.04 + (tip[2] - 0.04) * share];
    const halfWidth = 0.035 - 0.027 * share;
    cab.add(createRodGeometry([-halfWidth, along[1], along[2]], [halfWidth, along[1], along[2]], 0.004, 4), palette.brass, 'metal');
  }
  cab.add(placed(createDiscGeometry(0.018, 0.02, 8), { at: tip, turn: [0, Math.PI / 2, 0] }), palette.brass, 'metal');
}
