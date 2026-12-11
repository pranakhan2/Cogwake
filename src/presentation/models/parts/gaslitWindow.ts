// Windows that glow with warm gaslight: a lit pane behind a frame, with a
// stone sill, and an optional round-arched head.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createDiscGeometry } from './basicSolids';
import { pointOnWall, turnTowards } from './facing';
import type { WallFacing } from './facing';

export interface GaslitWindowOptions {
  /** Centre of the window on the wall's outer surface. */
  readonly at: Vec3;
  readonly facing: WallFacing;
  readonly width: number;
  readonly height: number;
  readonly frameColour?: Color;
  readonly hasArchedHead?: boolean;
}

const frameWidth = 0.012;

export function addGaslitWindow(assembly: ModelAssembly, window: GaslitWindowOptions): void {
  const turn = turnTowards(window.facing);
  const frameColour = window.frameColour ?? palette.timberDark;
  const { width, height } = window;
  const onWall = (sideways: number, up: number, outwards: number): Vec3 => pointOnWall(window.at, window.facing, sideways, up, outwards);
  const addBox = (boxWidth: number, boxHeight: number, depth: number, where: Vec3, colour: Color): void => {
    const box = createBevelledBoxGeometry({ width: boxWidth, height: boxHeight, depth }, Math.min(boxWidth, boxHeight, depth) * 0.25);
    assembly.add(placed(box, { at: where, turn }), colour);
  };

  const pane = createBevelledBoxGeometry({ width, height, depth: 0.012 }, 0.002);
  assembly.add(placed(pane, { at: onWall(0, -height / 2, 0.002), turn }), palette.gaslight, 'gaslight');

  addBox(width + frameWidth * 3, frameWidth * 1.6, 0.034, onWall(0, -height / 2 - frameWidth * 1.6, 0.01), palette.stoneLight);
  addBox(width + frameWidth * 2, frameWidth, 0.022, onWall(0, height / 2, 0.006), frameColour);
  for (const side of [-1, 1]) addBox(frameWidth, height, 0.022, onWall(side * (width / 2 + frameWidth / 2), -height / 2, 0.006), frameColour);
  addBox(frameWidth * 0.6, height, 0.018, onWall(0, -height / 2, 0.006), frameColour);
  addBox(width, frameWidth * 0.6, 0.018, onWall(0, height * 0.08, 0.006), frameColour);

  if (window.hasArchedHead === true) {
    const arch = createDiscGeometry(width / 2, 0.012, 10);
    arch.scale(1, 0.75, 1);
    assembly.add(placed(arch, { at: onWall(0, height / 2, 0.002), turn }), palette.gaslight, 'gaslight');
    const archFrame = createDiscGeometry(width / 2 + frameWidth, 0.01, 10);
    archFrame.scale(1, 0.78, 1);
    assembly.add(placed(archFrame, { at: onWall(0, height / 2, -0.002), turn }), frameColour);
  }
}
