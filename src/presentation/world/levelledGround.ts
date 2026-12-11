// The shape the height levels give the land: a smooth surface that passes
// exactly through each tile's level at the tile centre and rolls between
// neighbouring tiles. A step of one level between tiles becomes a gentle
// slope, as track may climb; a step of two becomes a short, steep bank or
// cliff, so the player can see why track cannot climb it.
//
// Between tile centres the levels are blended first along each row, then
// between rows. The blend is a smooth S-curve whose steep middle narrows as
// the step between the two levels grows, which is what turns big steps into
// cliffs while keeping small ones soft.

import { heightLevelAt, type HeightField } from '../../simulation/terrain';
import { levelHeight } from './levelHeights';

/** A step of this many levels or fewer is a rolling slope over the whole way between tile centres. */
const rollingStepLevels = 1;
/** By a step of this many levels the slope is squeezed into the middle `cliffBandFraction` of the way. */
const cliffStepLevels = 2;
const cliffBandFraction = 0.36;

/** Height above level 0, in world units, of the levelled land at any world point. */
export function levelledHeightAt(heights: HeightField, x: number, z: number): number {
  const westColumn = Math.floor(x);
  const northRow = Math.floor(z);
  const acrossFraction = x - westColumn;
  const downFraction = z - northRow;
  const levelAt = (column: number, row: number) => heightLevelAt(heights, { column, row });
  const northLevel = blendLevels(levelAt(westColumn, northRow), levelAt(westColumn + 1, northRow), acrossFraction);
  const southLevel = blendLevels(levelAt(westColumn, northRow + 1), levelAt(westColumn + 1, northRow + 1), acrossFraction);
  return blendLevels(northLevel, southLevel, downFraction) * levelHeight;
}

/** From `fromLevel` at fraction 0 to `toLevel` at fraction 1, flat at both ends. */
function blendLevels(fromLevel: number, toLevel: number, fraction: number): number {
  const step = Math.abs(toLevel - fromLevel);
  const cliffness = Math.min(Math.max((step - rollingStepLevels) / (cliffStepLevels - rollingStepLevels), 0), 1);
  const bandWidth = 1 - (1 - cliffBandFraction) * cliffness;
  const bandStart = (1 - bandWidth) / 2;
  const withinBand = Math.min(Math.max((fraction - bandStart) / bandWidth, 0), 1);
  const eased = withinBand * withinBand * (3 - 2 * withinBand);
  return fromLevel + (toLevel - fromLevel) * eased;
}
