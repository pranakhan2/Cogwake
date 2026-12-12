// What the home island's depot holds when a new game begins.

import type { ResourceAmounts } from './resources';

/**
 * Enough for a lumber camp, a quarry, two cottages and a farm, a first
 * short stretch of track with its two stations, and a good start on the
 * rest of the loop (the first train comes free with it), so the opening is
 * spent building rather than waiting for wood.
 */
export const homeDepotStartingStock: ResourceAmounts = {
  wood: 150,
  stone: 60,
  food: 30,
};
