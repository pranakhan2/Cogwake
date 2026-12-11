// A cog wheel with chunky square teeth, a hub and lightening holes, lying
// with its axle along z and centred on the origin.

import { ExtrudeGeometry, Path, Shape } from 'three';
import type { BufferGeometry } from 'three';

export interface GearOptions {
  readonly radius: number;
  readonly toothCount: number;
  readonly thickness: number;
  /** Tooth height as a share of the radius. */
  readonly toothDepth?: number;
  /** Round holes between hub and rim, for a lighter, more mechanical look. */
  readonly holeCount?: number;
}

export function createGearGeometry(gear: GearOptions): BufferGeometry {
  const rootRadius = gear.radius * (1 - (gear.toothDepth ?? 0.18));
  const outline = new Shape();
  const stepsPerTooth = 4;
  const totalSteps = gear.toothCount * stepsPerTooth;
  for (let step = 0; step < totalSteps; step += 1) {
    // Each tooth: rise to the tip, run across it, fall back, run along the root.
    const isTipStep = step % stepsPerTooth === 1 || step % stepsPerTooth === 2;
    const radius = isTipStep ? gear.radius : rootRadius;
    const angle = ((step + 0.5) / totalSteps) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (step === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();

  const holeCount = gear.holeCount ?? 0;
  const holeRadius = (rootRadius * 0.28);
  for (let hole = 0; hole < holeCount; hole += 1) {
    const angle = (hole / holeCount) * Math.PI * 2;
    const centreDistance = rootRadius * 0.58;
    const holePath = new Path();
    holePath.absarc(Math.cos(angle) * centreDistance, Math.sin(angle) * centreDistance, holeRadius, 0, Math.PI * 2, true);
    outline.holes.push(holePath);
  }

  const bevel = gear.thickness * 0.2;
  const geometry = new ExtrudeGeometry(outline, {
    depth: gear.thickness - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geometry.translate(0, 0, -(gear.thickness - bevel * 2) / 2);
  return geometry;
}
