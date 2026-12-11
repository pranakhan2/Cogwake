// The steamship's hull, seen from above as a long rounded stern and a sharp
// bow, extruded upwards and drawn in below the waterline so it sits in the
// water like a real hull rather than a box.

import { ExtrudeGeometry, Shape } from 'three';
import type { BufferGeometry } from 'three';

export interface HullOutline {
  /** Overall length; the bow points along +z. */
  readonly length: number;
  readonly beam: number;
}

/**
 * A slice of the hull between two heights. Below `waterlineHeight` the sides
 * curve in towards the keel by up to `tuckIn` of the beam.
 */
export function createHullSliceGeometry(outline: HullOutline, bottom: number, top: number, tuckIn = 0): BufferGeometry {
  const geometry = new ExtrudeGeometry(createDeckPlan(outline), { depth: top - bottom, bevelEnabled: false, curveSegments: 6 });
  // The plan is drawn with the bow towards -y so that turning it upright points the bow along +z.
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bottom, 0);
  if (tuckIn > 0) tuckInBelowWaterline(geometry, bottom, tuckIn);
  return geometry;
}

function createDeckPlan(outline: HullOutline): Shape {
  const halfBeam = outline.beam / 2;
  const bowZ = outline.length * 0.53;
  const sternZ = -outline.length * 0.47;
  const shoulderZ = outline.length * 0.14;
  const quarterZ = sternZ + outline.beam * 0.45;
  // Plan coordinates: x across the ship, y = -z along it.
  const plan = new Shape();
  plan.moveTo(-halfBeam, -quarterZ);
  plan.lineTo(-halfBeam, -shoulderZ);
  plan.quadraticCurveTo(-halfBeam * 0.95, -(bowZ * 0.8), 0, -bowZ);
  plan.quadraticCurveTo(halfBeam * 0.95, -(bowZ * 0.8), halfBeam, -shoulderZ);
  plan.lineTo(halfBeam, -quarterZ);
  plan.quadraticCurveTo(halfBeam * 0.95, -sternZ, 0, -sternZ);
  plan.quadraticCurveTo(-halfBeam * 0.95, -sternZ, -halfBeam, -quarterZ);
  return plan;
}

function tuckInBelowWaterline(geometry: BufferGeometry, keelHeight: number, tuckIn: number): void {
  const positions = geometry.getAttribute('position');
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const height = positions.getY(vertex);
    const depthBelow = Math.max(0, -height) / Math.max(0.0001, -keelHeight);
    const squeeze = 1 - tuckIn * depthBelow;
    positions.setX(vertex, positions.getX(vertex) * squeeze);
    positions.setZ(vertex, positions.getZ(vertex) * (1 - tuckIn * 0.4 * depthBelow));
  }
}
