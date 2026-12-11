// A brass emblem that floats over a building needing the player's help: a
// cog with a glowing gaslight face bearing an exclamation mark, and a small
// brass point beneath it aimed at the roof. The world turns it to face the
// camera and lets it bob; the model itself only shows the shape.

import { ConeGeometry, Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { palette } from '../materials';
import { createBallGeometry, createDiscGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createGearGeometry } from '../parts/gear';

/** From the emblem's origin (its middle) down to the tip of its point. */
export const attentionMarkerPointDepth = 0.21;

/** The emblem, facing +z, centred on its origin. Made of shared materials only; dispose its geometries when done. */
export function createAttentionMarkerObject(): Group {
  const emblem = new ModelAssembly({ seed: 71, facetShadeVariation: 0.02 });
  emblem.add(createGearGeometry({ radius: 0.13, toothCount: 10, thickness: 0.03, toothDepth: 0.2 }), palette.brass, 'metal');
  emblem.add(placed(createDiscGeometry(0.088, 0.04, 16), { at: [0, 0, 0.002] }), palette.gaslight, 'gaslight');
  emblem.add(placed(createBevelledBoxGeometry({ width: 0.026, height: 0.075, depth: 0.012 }, 0.004), { at: [0, -0.012, 0.022] }), palette.ironDark);
  emblem.add(placed(createBallGeometry(0.015, 0), { at: [0, -0.04, 0.024] }), palette.ironDark);
  const point = new ConeGeometry(0.04, 0.08, 4);
  point.rotateX(Math.PI);
  emblem.add(placed(point, { at: [0, -attentionMarkerPointDepth + 0.04, 0] }), palette.brassLight, 'metal');
  const object = emblem.buildGroup('attention marker');
  object.traverse((child) => {
    child.castShadow = false;
    child.receiveShadow = false;
  });
  return object;
}
