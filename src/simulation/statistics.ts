// Running totals the milestones measure, kept since the game began.

import type { ResourceAmounts } from '../game-data';

export interface Statistics {
  /**
   * Goods brought into depots and harbours by collection, trains and ships
   * since the game began. Construction refunds and the starting stock do not count.
   */
  resourcesDeliveredToStorehouses: ResourceAmounts;
  /** Units of goods unloaded by trains at their destination stop. */
  cargoUnitsDeliveredByTrain: number;
  /** Units of food eaten in cottages: one unit is one meal for the whole cottage. */
  mealsEatenInCottages: number;
}

export function emptyStatistics(): Statistics {
  return { resourcesDeliveredToStorehouses: {}, cargoUnitsDeliveredByTrain: 0, mealsEatenInCottages: 0 };
}

export function copyOfStatistics(statistics: Statistics): Statistics {
  return { ...statistics, resourcesDeliveredToStorehouses: { ...statistics.resourcesDeliveredToStorehouses } };
}
