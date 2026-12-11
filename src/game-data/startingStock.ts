// What the home island's depot holds when a new game begins.

import type { ResourceAmounts } from './resources';

/** Enough for a lumber camp, two cottages and a farm, with some to spare. */
export const homeDepotStartingStock: ResourceAmounts = {
  wood: 60,
  stone: 20,
  food: 20,
};
