// A worker: a small, sturdy figure in a work coat and cap with brass goggles
// pushed up on the brim, about 0.15 tall, so a worker stands a head shorter
// than a cottage door (0.16) the way a person would. Legs and arms swing
// with every stride (see limbSwingMaterial) while the body bobs and leans
// into the walk; WorkerViews tells the figure how fast it is really moving
// over the ground, so the feet keep pace with it instead of sliding.
// Successive workers wear different outfits. Every worker in one outfit
// shares one geometry, and each worker is a single draw call. On a building
// site a worker can hammer or carry (see WorkingArms).

import { BufferAttribute, Color, Group, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { StrideGait } from '../animation/StrideGait';
import { WorkingArms, type ArmWork } from '../animation/WorkingArms';
import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { createGameModel, sharedGeometryFlag } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createBallGeometry, createColumnGeometry, createDomeGeometry, createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import {
  armSwingDirection,
  createLimbSwingMaterial,
  createLimbSwingShadowMaterial,
  createStrideUniforms,
  limbAttributeName,
  type LimbSwing,
} from './limbSwingMaterial';

/** The figure's proportions, in tiles. The legs swing about the hips, the arms about the shoulders. */
export const workerFigure = {
  height: 0.15,
  hipHeight: 0.062,
  shoulderHeight: 0.106,
  headCentreHeight: 0.124,
  headRadius: 0.02,
  /** How far each shoulder is from the middle of the body, sideways. */
  shoulderSideways: 0.026,
  /** From shoulder to the middle of the hand. */
  armReach: 0.045,
} as const;

/** A worker the world can tell how fast it is walking. */
export interface WorkerModel extends GameModel {
  /** Speed over the ground, tiles per second; the stride keeps pace with it. */
  setGroundSpeed(tilesPerSecond: number): void;
  /** The colour of the worker's coat, for markers that stand in for the figure from far away. */
  readonly coatColour: Color;
  /** What the arms are doing: swinging with the walk, hammering or carrying. */
  setArmWork(work: ArmWork): void;
  /** How far the hammering arm (on the figure's +x side) is raised forward, in radians. */
  hammerArmRaisedRadians(): number;
  /** Counts up by one each time a hammer blow lands. */
  strikesLanded(): number;
}

interface Outfit {
  readonly coat: Color;
  readonly trousers: Color;
  readonly cap: Color;
}

// Saturated coats against the soft greens of the land, so workers read at a glance.
const outfits: readonly Outfit[] = [
  { coat: new Color('#3f6aa0'), trousers: palette.timberDark, cap: palette.timber },
  { coat: new Color('#c0583a'), trousers: palette.ironDark, cap: palette.copperDark },
  { coat: palette.patinaTeal, trousers: palette.timberDark, cap: palette.ironDark },
  { coat: new Color('#e2c35a'), trousers: palette.clothBlue, cap: palette.timberDark },
  { coat: palette.cream, trousers: palette.ironDark, cap: palette.copper },
];

const outfitGeometries = new Map<Outfit, BufferGeometry>();
let workersMade = 0;

export function createWorkerModel(): WorkerModel {
  const outfit = outfits[workersMade % outfits.length] ?? outfits[0];
  workersMade += 1;
  if (outfit === undefined) throw new Error('Workers need at least one outfit');

  const stride = createStrideUniforms();
  const material = createLimbSwingMaterial(stride);
  const shadowMaterial = createLimbSwingShadowMaterial(stride);
  const figure = new Mesh(geometryFor(outfit), material);
  figure.name = 'worker';
  figure.castShadow = true;
  figure.receiveShadow = true;
  figure.customDepthMaterial = shadowMaterial;
  figure.userData[sharedGeometryFlag] = true;

  // The figure bobs and leans inside its object, so the world's own placement and heading stay untouched.
  const body = new Group();
  body.add(figure);
  const object = new Group();
  object.name = 'worker';
  object.add(body);
  const gait = new StrideGait(body, stride, workerFigure.hipHeight);
  const goldenRatioFraction = 0.618;
  const arms = new WorkingArms(stride, (workersMade * goldenRatioFraction) % 1);
  const model = createGameModel({ object, animators: [gait, arms], spinUpRate: 6, ownedMaterials: [material, shadowMaterial] });
  return {
    ...model,
    coatColour: outfit.coat,
    setGroundSpeed: (tilesPerSecond) => gait.setGroundSpeed(tilesPerSecond),
    setArmWork: (work) => arms.setWork(work),
    hammerArmRaisedRadians: () => arms.hammerArmRaisedRadians,
    strikesLanded: () => arms.strikesLanded,
  };
}

function geometryFor(outfit: Outfit): BufferGeometry {
  const existing = outfitGeometries.get(outfit);
  if (existing !== undefined) return existing;
  const still: LimbSwing = { swingDirection: 0, jointHeight: 0 };
  const parts = [
    buildPart((assembly) => addBodyAndHead(assembly, outfit), still),
    ...[-1, 1].flatMap((side) => [
      buildPart((assembly) => addLeg(assembly, outfit, side), { swingDirection: side, jointHeight: workerFigure.hipHeight }),
      buildPart((assembly) => addArm(assembly, outfit, side), { swingDirection: armSwingDirection(side), jointHeight: workerFigure.shoulderHeight }),
    ]),
  ];
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  merged.computeBoundingSphere();
  outfitGeometries.set(outfit, merged);
  return merged;
}

/** Builds one rigid part of the figure and tags every vertex with how it swings. */
function buildPart(addParts: (assembly: ModelAssembly) => void, swing: LimbSwing): BufferGeometry {
  const assembly = new ModelAssembly({ seed: 83, facetShadeVariation: 0.02 });
  addParts(assembly);
  const geometry = assembly.buildSingleMesh('worker part').geometry;
  const vertexCount = geometry.getAttribute('position').count;
  const limb = new Float32Array(vertexCount * 2);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    limb[vertex * 2] = swing.swingDirection;
    limb[vertex * 2 + 1] = swing.jointHeight;
  }
  geometry.setAttribute(limbAttributeName, new BufferAttribute(limb, 2));
  return geometry;
}

function addLeg(worker: ModelAssembly, outfit: Outfit, side: number): void {
  const hipX = side * 0.012;
  worker.add(placed(createBevelledBoxGeometry({ width: 0.016, height: 0.012, depth: 0.026 }, 0.004), { at: [hipX, 0, 0.004] }), palette.ironDark);
  worker.add(placed(createColumnGeometry(0.0085, workerFigure.hipHeight - 0.008, 0.0105, 6), { at: [hipX, 0.008, 0] }), outfit.trousers);
}

function addArm(worker: ModelAssembly, outfit: Outfit, side: number): void {
  const shoulderX = side * workerFigure.shoulderSideways;
  const handAt: [number, number, number] = [side * 0.031, 0.062, 0.004];
  worker.add(createRodGeometry([shoulderX, workerFigure.shoulderHeight - 0.002, 0], handAt, 0.0075, 5), outfit.coat);
  worker.add(placed(createBallGeometry(0.0078, 0), { at: [handAt[0], handAt[1] - 0.003, handAt[2]] }), palette.skin);
}

function addBodyAndHead(worker: ModelAssembly, outfit: Outfit): void {
  // Coat: a flared skirt below a fuller chest, belted in brass.
  worker.add(placed(createColumnGeometry(0.027, 0.03, 0.023, 8), { at: [0, 0.052, 0] }), outfit.coat);
  worker.add(placed(createColumnGeometry(0.023, 0.032, 0.021, 8), { at: [0, 0.08, 0] }), outfit.coat);
  worker.add(placed(createColumnGeometry(0.0245, 0.006, 0.0245, 8), { at: [0, 0.078, 0] }), palette.brass);
  worker.add(placed(createColumnGeometry(0.015, 0.008, 0.011, 8), { at: [0, 0.111, 0] }), palette.cream);
  const { headCentreHeight: headCentre, headRadius } = workerFigure;
  worker.add(placed(createBallGeometry(headRadius, 1), { at: [0, headCentre, 0] }), palette.skin);
  worker.add(placed(createBallGeometry(0.0045, 0), { at: [0, headCentre - 0.003, headRadius] }), mixOf(palette.skin, palette.copper, 0.3));
  // A cap with goggles on the brim.
  worker.add(placed(createDomeGeometry(headRadius * 1.06, 8, 2), { at: [0, headCentre + 0.005, -0.001], scale: [1, 0.8, 1] }), outfit.cap);
  worker.add(placed(createColumnGeometry(0.018, 0.004, 0.018, 8), { at: [0, headCentre + 0.004, 0.014], scale: [1.1, 1, 0.8] }), outfit.cap);
  for (const side of [-1, 1]) {
    worker.add(placed(createRingGeometry(0.006, 0.002, 8), { at: [side * 0.008, headCentre + 0.016, 0.016], turn: [-0.5, 0, 0] }), palette.brassLight);
  }
}
