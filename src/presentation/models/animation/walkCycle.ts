// The walk every figure shares, a worker strolling or a carter pushing a
// barrow: how far the legs swing at a given ground speed, how fast they
// cycle so the planted foot keeps pace with the ground, and how far the
// hips dip as the legs spread (a leg is a fixed length). Kept apart from any
// one model so walkers and cart pushers read as the same people.

import { MathUtils } from 'three';

/** At this speed the legs reach an ordinary walking swing. */
const fullWalkSpeedTilesPerSecond = 0.45;
const walkingLegSwingRadians = 0.72;
/** In a hurry (fast game speeds) the legs reach further, up to this, rather than only spinning faster. */
const hurryingLegSwingRadians = 0.95;
/** At this speed the legs reach their hurrying swing. */
const fullHurrySpeedTilesPerSecond = 1.4;
/** Below this the swing is too small to measure a stride by; the walker is all but standing. */
const smallestMeasuredSwingRadians = 0.08;
/** Slower than this the walker is standing: the stride holds where it is rather than creeping on. */
const slowestSteppingSpeedTilesPerSecond = 0.02;
/** Legs this busy look frantic; past it, feet slide a little rather than blur. */
const mostStridesPerSecond = 4.5;
/** How quickly the swing grows when setting off and dies away when stopping, per second. */
const swingEasingRate = 7;
const fullTurn = Math.PI * 2;

/** Where a walker is in the cycle; each figure keeps its own. */
export interface WalkState {
  /** Radians through the walk cycle; one full turn is two steps. */
  stridePhase: number;
  /** How far the legs swing either side of upright now, in radians. */
  legSwing: number;
}

/** The largest swing of an ordinary walk, for scaling lean and bob by how hard someone walks. */
export const walkingLegSwing = walkingLegSwingRadians;

/** Moves the walk on by one frame at this ground speed. */
export function advanceWalk(walk: WalkState, groundSpeedTilesPerSecond: number, legLength: number, deltaSeconds: number): void {
  const wantedSwing = wantedLegSwing(groundSpeedTilesPerSecond);
  walk.legSwing = MathUtils.damp(walk.legSwing, wantedSwing, swingEasingRate, deltaSeconds);
  walk.stridePhase = (walk.stridePhase + stridesPerSecond(walk.legSwing, groundSpeedTilesPerSecond, legLength) * fullTurn * deltaSeconds) % fullTurn;
}

/** How far the hips sink below standing height at this point of the stride. */
export function hipDip(walk: WalkState, legLength: number): number {
  return legLength * (1 - Math.cos(walk.legSwing * Math.sin(walk.stridePhase)));
}

/** 0 standing, 1 walking briskly; more when hurrying. */
export function walkingEffort(walk: WalkState): number {
  return walk.legSwing / walkingLegSwingRadians;
}

function wantedLegSwing(speed: number): number {
  const walking = walkingLegSwingRadians * MathUtils.smoothstep(speed, 0, fullWalkSpeedTilesPerSecond);
  const hurrying = (hurryingLegSwingRadians - walkingLegSwingRadians) * MathUtils.smoothstep(speed, fullWalkSpeedTilesPerSecond, fullHurrySpeedTilesPerSecond);
  return walking + hurrying;
}

/** One stride is two steps: each foot is planted once and pushed back by twice its swing. */
function stridesPerSecond(legSwing: number, speed: number, legLength: number): number {
  if (speed < slowestSteppingSpeedTilesPerSecond) {
    return 0;
  }
  const swing = Math.max(legSwing, smallestMeasuredSwingRadians);
  const strideLength = 4 * legLength * Math.sin(swing);
  return Math.min(speed / strideLength, mostStridesPerSecond);
}
