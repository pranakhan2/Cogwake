// The order in which a construction site comes together, as functions of how
// much of the work is done (0 just placed, 1 finished). The ground is staked
// out first, then the building's own plinth rises as its foundations, then
// the scaffolding climbs to full height, and the building itself is revealed
// from the ground up behind it. The stages overlap so something is always
// visibly moving while the builders work.

import { MathUtils } from 'three';
import type { Building } from '../../../simulation';

/** The building's plinth (its foundations) rises over this stretch of the work. */
const foundationsStart = 0.04;
const foundationsEnd = 0.24;
/** Height the foundations stage reveals, in tiles: a typical plinth and a little more. */
export const foundationsHeightTiles = 0.07;

/** The scaffolding climbs from the ground to its full height over this stretch. */
const scaffoldStart = 0.12;
const scaffoldEnd = 0.58;

/** The walls and roof are revealed over this stretch, always a little behind the scaffolding. */
const wallsStart = 0.36;
const wallsEnd = 0.97;

/** How much of the work is done on a building, from 0 to 1; a finished building is 1. */
export function constructionFractionOf(building: Building): number {
  const construction = building.construction;
  if (construction === null) {
    return 1;
  }
  if (construction.workRequiredSeconds <= 0) {
    return 1;
  }
  return MathUtils.clamp(construction.workDoneSeconds / construction.workRequiredSeconds, 0, 1);
}

export function isUnderConstruction(building: Building): boolean {
  return building.construction !== null;
}

/**
 * How high above its base the building is revealed, in tiles, for a building
 * `buildingHeight` tall: the plinth first, then the walls and roof.
 */
export function revealedHeightAt(progress: number, buildingHeight: number): number {
  const foundations = foundationsHeightTiles * stretch(progress, foundationsStart, foundationsEnd);
  const walls = (buildingHeight - foundationsHeightTiles) * stretch(progress, wallsStart, wallsEnd);
  return foundations + Math.max(walls, 0);
}

/** How high the scaffolding stands, in tiles, for scaffolding `scaffoldHeight` tall when complete. */
export function scaffoldHeightAt(progress: number, scaffoldHeight: number): number {
  return scaffoldHeight * stretch(progress, scaffoldStart, scaffoldEnd);
}

/** The share of the building materials still waiting in the piles beside the site. */
export function materialsLeftAt(progress: number): number {
  return 1 - stretch(progress, foundationsStart, wallsEnd);
}

/** 0 before `start`, 1 after `end`, and a steady climb (eased at the very ends) between. */
function stretch(progress: number, start: number, end: number): number {
  const linear = MathUtils.clamp((progress - start) / (end - start), 0, 1);
  const eased = MathUtils.smoothstep(linear, 0, 1);
  // Mostly linear so the building grows at a steady pace, with just enough easing to avoid a jolt.
  return MathUtils.lerp(linear, eased, 0.35);
}
