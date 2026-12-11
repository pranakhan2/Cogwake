// A pair of railway wheels on one axle: red-painted spoked centres with
// dark iron tyres and flanges, brass hubs and, on driving wheels, crank pins
// for the coupling rods. The axle lies along x.

import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createDiscGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { addSpokedWheel } from '../parts/spokedWheel';

/** Distance between the two wheels of a pair, centre to centre. The world's rails should match it. */
export const railwayWheelGauge = 0.2;

export interface RailwayWheelPairOptions {
  readonly radius: number;
  readonly spokeCount: number;
  readonly hasCrankPin: boolean;
  readonly crankRadius: number;
  /** Centre of the axle; the origin by default, for a pair that turns as its own part. */
  readonly axleCentre?: Vec3;
}

export function addRailwayWheelPair(assembly: ModelAssembly, wheels: RailwayWheelPairOptions): void {
  const [centreX, centreY, centreZ] = wheels.axleCentre ?? [0, 0, 0];
  const halfGauge = railwayWheelGauge / 2;
  const turnToFaceSideways: Vec3 = [0, Math.PI / 2, 0];
  for (const side of [-1, 1]) {
    const wheelCentre: Vec3 = [centreX + side * halfGauge, centreY, centreZ];
    addSpokedWheel(assembly, {
      centre: wheelCentre,
      radius: wheels.radius * 0.92,
      spokeCount: wheels.spokeCount,
      rimThickness: wheels.radius * 0.12,
      rimColour: palette.roofRed,
      hubColour: palette.brass,
      axleAlongX: true,
      rimFinish: 'matte',
    });
    assembly.add(placed(createRingGeometry(wheels.radius * 0.94, wheels.radius * 0.08, 16), { at: wheelCentre, turn: turnToFaceSideways }), palette.ironDark);
    // The flange sits on the inside of the tyre, against the rail.
    assembly.add(placed(createDiscGeometry(wheels.radius * 1.06, 0.006, 16), { at: [wheelCentre[0] - side * 0.012, centreY, centreZ], turn: turnToFaceSideways }), palette.ironDark);
    if (wheels.hasCrankPin) {
      assembly.add(placed(createDiscGeometry(0.01, 0.03, 6), { at: [wheelCentre[0] + side * 0.02, centreY + wheels.crankRadius, centreZ], turn: turnToFaceSideways }), palette.brassLight, 'metal');
    }
  }
  assembly.add(createRodGeometry([centreX - halfGauge, centreY, centreZ], [centreX + halfGauge, centreY, centreZ], 0.008, 6), palette.ironDark);
}
