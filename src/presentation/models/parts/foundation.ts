// The stone plinth every building stands on. It reaches a little below the
// ground so a building sits firmly on gently sloping terrain, and its shared
// look ties all the buildings together as one family.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';

export interface FoundationOptions {
  readonly width: number;
  readonly depth: number;
  /** Height of the plinth's top above the ground. */
  readonly height: number;
  readonly centreX?: number;
  readonly centreZ?: number;
  readonly colour?: Color;
}

const depthBelowGround = 0.08;

export function addFoundation(assembly: ModelAssembly, foundation: FoundationOptions): void {
  const totalHeight = foundation.height + depthBelowGround;
  const plinth = createBevelledBoxGeometry({ width: foundation.width, height: totalHeight, depth: foundation.depth }, Math.min(0.02, foundation.height * 0.5));
  const at = [foundation.centreX ?? 0, -depthBelowGround, foundation.centreZ ?? 0] as const;
  assembly.add(placed(plinth, { at }), foundation.colour ?? palette.stoneLight);
}
