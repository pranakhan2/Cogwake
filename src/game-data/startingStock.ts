// What the home island's depot holds when a new game begins.

import type { ResourceAmounts } from './resources';

/**
 * Enough for a lumber camp, a quarry, two cottages and a farm, and a first
 * short stretch of track with its two stations, with a little to spare.
 */
export const homeDepotStartingStock: ResourceAmounts = {
  wood: 150,
  stone: 60,
  food: 30,
};
