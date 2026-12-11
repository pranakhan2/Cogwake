// The tools builders work with on a construction site: a small hammer and
// a plank to carry. Every builder's tool is an instance of one of these, so
// all the hammers in the world are one draw call, and all the planks another.

import type { BufferGeometry } from 'three';
import { workerFigure } from '../people/worker';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { palette } from '../materials';
import { createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';

/** From the hand to the far side of the hammer's head. */
export const hammerLengthTiles = 0.04;

/**
 * A small hammer for a figure whose shoulder is at the origin with the arm
 * hanging down along -y: the grip is at the hand, the handle carries on
 * along the arm and the head lies across its end.
 */
export function createHammerGeometry(): BufferGeometry {
  const hammer = new ModelAssembly({ seed: 5 });
  const headSize = 0.009;
  // The handle starts inside the fist, so no gap shows between hand and hammer.
  const gripFromShoulder = workerFigure.armReach - headSize / 2;
  const handleEnd = gripFromShoulder + hammerLengthTiles - headSize;
  hammer.add(createRodGeometry([0, -gripFromShoulder, 0], [0, -handleEnd, 0], 0.0028, 4), palette.timberLight);
  hammer.add(placed(createBevelledBoxGeometry({ width: headSize, height: headSize, depth: 0.024 }, 0), { at: [0, -handleEnd - headSize, 0] }), palette.iron);
  return hammer.buildSingleMesh('hammer').geometry;
}

/** A plank carried crosswise in both arms, centred on the origin. */
export function createCarriedPlankGeometry(): BufferGeometry {
  const plank = new ModelAssembly({ seed: 6 });
  plank.add(placed(createBevelledBoxGeometry({ width: 0.15, height: 0.011, depth: 0.03 }, 0), { at: [0, 0, 0], turn: [0, 0.08, 0] }), palette.timberLight);
  return plank.buildSingleMesh('carried plank').geometry;
}
