// A quiet sign over a producer whose land is running thin: a small round
// plaque of timber holding a stump with one green shoot, ringed in dull
// brass. Smaller and calmer than the attention emblem (no glow, no "!"):
// it says "this patch is tired", not "help". The world turns it to face the
// camera; the model itself only shows the shape.

import { Group } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { palette } from '../materials';
import { createColumnGeometry, createDiscGeometry, createRingGeometry } from '../parts/basicSolids';
import { createLumpyBallGeometry } from '../parts/lumpyBall';

/** The plaque, facing +z, centred on its origin. Made of shared materials only; dispose its geometries when done. */
export function createThinLandMarkerObject(): Group {
  const plaque = new ModelAssembly({ seed: 83, facetShadeVariation: 0.03 });
  plaque.add(createDiscGeometry(0.075, 0.02, 14), mixOf(palette.cream, palette.timberLight, 0.35));
  plaque.add(createRingGeometry(0.075, 0.01, 14), mixOf(palette.brass, palette.ironDark, 0.3), 'metal');
  plaque.add(placed(createColumnGeometry(0.022, 0.03, 0.018, 7), { at: [0, -0.04, 0.012], turn: [Math.PI / 2, 0, 0] }), palette.timberDark);
  plaque.add(placed(createColumnGeometry(0.004, 0.05, 0.003, 4), { at: [0.004, -0.03, 0.016] }), palette.foliageDark);
  plaque.add(placed(createLumpyBallGeometry({ radius: 0.016, lumpiness: 0.15, seed: 84, detail: 0 }), { at: [-0.008, 0.02, 0.018], scale: [1.3, 0.8, 0.6] }), palette.foliageLight);
  plaque.add(placed(createLumpyBallGeometry({ radius: 0.014, lumpiness: 0.15, seed: 85, detail: 0 }), { at: [0.016, 0.012, 0.018], scale: [1.3, 0.8, 0.6] }), palette.forest);
  const object = plaque.buildGroup('thin land marker');
  object.traverse((child) => {
    child.castShadow = false;
    child.receiveShadow = false;
  });
  return object;
}
