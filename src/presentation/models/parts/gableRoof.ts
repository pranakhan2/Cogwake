// A pitched roof with two thick, overhanging slopes, filled gable ends and a
// brass ridge. The ridge runs along x unless the roof is turned.

import type { Color } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed, quarterTurn } from '../assembly/placement';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';
import { createRodGeometry } from './basicSolids';
import { createPrismGeometry } from './convexShape';

export interface GableRoofOptions {
  /** Centre of the walls' top, in model space. */
  readonly centreX: number;
  readonly centreZ: number;
  readonly eavesHeight: number;
  /** Wall span along the ridge. */
  readonly length: number;
  /** Wall span across the ridge. */
  readonly span: number;
  /** How far the ridge rises above the eaves. */
  readonly rise: number;
  readonly overhang: number;
  readonly roofColour: Color;
  readonly gableColour: Color;
  /** True turns the ridge to run front to back (along z). */
  readonly ridgeRunsFrontToBack?: boolean;
  readonly thickness?: number;
}

export function addGableRoof(assembly: ModelAssembly, roof: GableRoofOptions): void {
  const turn = roof.ridgeRunsFrontToBack === true ? quarterTurn : 0;
  const thickness = roof.thickness ?? 0.04;
  const halfSpan = roof.span / 2;
  const pitch = Math.atan2(roof.rise, halfSpan);
  const slopeLength = (halfSpan + roof.overhang) / Math.cos(pitch);
  const ridgeHeight = roof.eavesHeight + roof.rise;
  const roofLength = roof.length + roof.overhang * 2;

  for (const side of [1, -1]) {
    const slope = createBevelledBoxGeometry({ width: roofLength, height: thickness, depth: slopeLength }, thickness * 0.4);
    slope.translate(0, 0, side * slopeLength / 2);
    slope.rotateX(side * pitch);
    assembly.add(placed(slope, { at: [roof.centreX, ridgeHeight, roof.centreZ], turn: [0, turn, 0] }), roof.roofColour);
  }

  const gable = createPrismGeometry(roof.length, roof.span, roof.rise);
  assembly.add(placed(gable, { at: [roof.centreX, roof.eavesHeight, roof.centreZ], turn: [0, turn, 0] }), roof.gableColour);

  const halfRidge = roofLength / 2 + 0.01;
  const ridge = createRodGeometry([-halfRidge, 0, 0], [halfRidge, 0, 0], thickness * 0.75, 6);
  assembly.add(placed(ridge, { at: [roof.centreX, ridgeHeight + thickness * 0.6, roof.centreZ], turn: [0, turn, 0] }), palette.brass, 'metal');
}
