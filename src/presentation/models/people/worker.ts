// A worker: a chunky little figure in a work coat and cap with brass goggles
// pushed up on the brim. Workers are drawn deliberately large (0.22 tall)
// so they read from a high camera. While walking they bob and waddle; when
// they stop, they stand still. Successive workers wear different outfits.
// Every worker in one outfit shares one geometry, and each is a single
// draw call.

import { Group, Mesh } from 'three';
import type { BufferGeometry, Color } from 'three';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { createGameModel, sharedGeometryFlag } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { WalkingGait } from '../animation/WalkingGait';
import type { GameModel } from '../GameModel';
import { matteMaterial, palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createBallGeometry, createColumnGeometry, createDomeGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';

interface Outfit {
  readonly coat: Color;
  readonly trousers: Color;
  readonly cap: Color;
}

const outfits: readonly Outfit[] = [
  { coat: palette.clothBlue, trousers: palette.timberDark, cap: palette.timber },
  { coat: palette.clothGreen, trousers: palette.ironDark, cap: palette.copperDark },
  { coat: palette.roofRed, trousers: palette.timberDark, cap: palette.ironDark },
  { coat: mixOf(palette.cream, palette.sand, 0.5), trousers: palette.clothBlue, cap: palette.timberDark },
  { coat: palette.patinaTeal, trousers: palette.timberDark, cap: palette.timber },
];

const outfitGeometries = new Map<Outfit, BufferGeometry>();
let workersMade = 0;

export function createWorkerModel(): GameModel {
  const outfit = outfits[workersMade % outfits.length] ?? outfits[0];
  workersMade += 1;
  if (outfit === undefined) throw new Error('Workers need at least one outfit');

  const figure = new Mesh(geometryFor(outfit), matteMaterial);
  figure.name = 'worker';
  figure.castShadow = true;
  figure.receiveShadow = true;
  figure.userData[sharedGeometryFlag] = true;

  // The figure waddles inside its object, so the world's own placement and heading stay untouched.
  const body = new Group();
  body.add(figure);
  const object = new Group();
  object.name = 'worker';
  object.add(body);
  return createGameModel({ object, animators: [new WalkingGait(body)], spinUpRate: 8 });
}

function geometryFor(outfit: Outfit): BufferGeometry {
  const existing = outfitGeometries.get(outfit);
  if (existing !== undefined) return existing;
  const assembly = new ModelAssembly({ seed: 83, facetShadeVariation: 0.02 });
  addFigure(assembly, outfit);
  const [mesh] = assembly.buildMeshes();
  if (mesh === undefined) throw new Error('A worker figure has no parts');
  outfitGeometries.set(outfit, mesh.geometry);
  return mesh.geometry;
}

function addFigure(worker: ModelAssembly, outfit: Outfit): void {
  for (const side of [-1, 1]) {
    worker.add(placed(createBevelledBoxGeometry({ width: 0.026, height: 0.02, depth: 0.04 }, 0.006), { at: [side * 0.018, 0, 0.006] }), palette.ironDark);
    worker.add(placed(createColumnGeometry(0.013, 0.06, 0.015, 6), { at: [side * 0.018, 0.018, 0] }), outfit.trousers);
  }
  // Coat: a flared skirt below a fuller chest, belted in brass.
  worker.add(placed(createColumnGeometry(0.04, 0.045, 0.034, 8), { at: [0, 0.07, 0] }), outfit.coat);
  worker.add(placed(createColumnGeometry(0.034, 0.05, 0.03, 8), { at: [0, 0.112, 0] }), outfit.coat);
  worker.add(placed(createColumnGeometry(0.036, 0.008, 0.036, 8), { at: [0, 0.108, 0] }), palette.brass);
  worker.add(placed(createColumnGeometry(0.022, 0.012, 0.016, 8), { at: [0, 0.158, 0] }), palette.cream);
  for (const side of [-1, 1]) {
    worker.add(createRodGeometry([side * 0.034, 0.155, 0], [side * 0.046, 0.095, 0.008], 0.011, 5), outfit.coat);
    worker.add(placed(createBallGeometry(0.012, 0), { at: [side * 0.047, 0.088, 0.01] }), palette.skin);
  }
  // A big friendly head under a cap with goggles on the brim.
  const headCentre = 0.183;
  worker.add(placed(createBallGeometry(0.033, 1), { at: [0, headCentre, 0] }), palette.skin);
  worker.add(placed(createBallGeometry(0.006, 0), { at: [0, headCentre - 0.004, 0.033] }), mixOf(palette.skin, palette.copper, 0.3));
  worker.add(placed(createDomeGeometry(0.035, 8, 2), { at: [0, headCentre + 0.008, -0.002], scale: [1, 0.8, 1] }), outfit.cap);
  worker.add(placed(createColumnGeometry(0.03, 0.006, 0.03, 8), { at: [0, headCentre + 0.006, 0.022], scale: [1.1, 1, 0.8] }), outfit.cap);
  for (const side of [-1, 1]) {
    worker.add(placed(createRingGeometry(0.009, 0.003, 8), { at: [side * 0.013, headCentre + 0.026, 0.026], turn: [-0.5, 0, 0] }), palette.brassLight);
  }
}
