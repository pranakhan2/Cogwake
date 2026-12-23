// A single fish, nose along +z: a slim silver body and a forked tail. Hung
// on racks, heaped in nets, and drawn as the shoals off a fishery.

import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createBallGeometry } from './basicSolids';

/** `length` is nose to tail. */
export function createFishGeometry(length: number): BufferGeometry {
  const body = createBallGeometry(0.5, 1);
  body.scale(length * 0.26, length * 0.34, length * 0.8);
  const tail = createBallGeometry(0.5, 0);
  tail.scale(length * 0.08, length * 0.34, length * 0.24);
  tail.translate(0, 0, -length * 0.46);
  const parts = [body, tail].map((part) => (part.index === null ? part : part.toNonIndexed()));
  return mergeGeometries(parts);
}
