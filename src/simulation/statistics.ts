// Running totals kept since the game began. Counted milestones measure the
// growth of these from when they became current (see progression), and the
// interface reads them for its figures.

import type { ResourceAmounts } from '../game-data';
import type { IslandId } from './entityIds';

export interface Statistics {
  /**
   * Goods brought into depots and harbours by carts, trains (via carts) and
   * ships since the game began. Construction refunds and the starting stock do not count.
   */
  resourcesDeliveredToStorehouses: ResourceAmounts;
  /** Units of goods unloaded by trains at the station they were bound for. */
  cargoUnitsDeliveredByTrain: number;
  /** Passengers set down by trains at the station they were riding to. */
  passengersCarriedByTrain: number;
  /** Goods and passengers set down by trains (every railway is a loop). */
  trainDeliveriesAroundLoops: number;
  /** Goods carts brought in from producers that only a road puts within their reach. */
  goodsBroughtInByRoad: number;
  /** Tiles of branch track, and of bridge track anywhere, that builders have finished. */
  branchAndBridgeTrackTilesBuilt: number;
  /** Goods ships have landed at harbours, by the island of the harbour. */
  goodsLandedByShipsByIslandId: Record<IslandId, number>;
  /** Units of food eaten in cottages: one unit is one meal for the whole cottage. */
  mealsEatenInCottages: number;
  /** The same meals, by which food was eaten; counted since there was more than one. */
  foodEatenInCottages: ResourceAmounts;
}

export function emptyStatistics(): Statistics {
  return {
    resourcesDeliveredToStorehouses: {},
    cargoUnitsDeliveredByTrain: 0,
    passengersCarriedByTrain: 0,
    trainDeliveriesAroundLoops: 0,
    goodsBroughtInByRoad: 0,
    branchAndBridgeTrackTilesBuilt: 0,
    goodsLandedByShipsByIslandId: {},
    mealsEatenInCottages: 0,
    foodEatenInCottages: {},
  };
}

export function copyOfStatistics(statistics: Statistics): Statistics {
  return {
    ...statistics,
    resourcesDeliveredToStorehouses: { ...statistics.resourcesDeliveredToStorehouses },
    goodsLandedByShipsByIslandId: { ...statistics.goodsLandedByShipsByIslandId },
    foodEatenInCottages: { ...statistics.foodEatenInCottages },
  };
}
