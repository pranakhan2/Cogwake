// What the goal guidance says to the player: one piece of advice at a time,
// in words from the text catalogue, with the action a tap on it performs.
// Actions are plain data, so the interface can carry them out and a test
// can follow them exactly as a player would.

import type { BuildingKind, ResourceKind } from '../../game-data';
import type { BuildingId, IslandId, SeaRouteDirection, SeaRouteId, TileCoordinate } from '../../simulation';

/** Where a suggested building should stand, so its job gets done. */
export type SitePurpose =
  /**
   * Inside the catchment of every one of these depots, harbours or stations,
   * so they collect its goods or supply it; nearest the first.
   */
  | { readonly kind: 'collectedBy'; readonly serverIds: readonly BuildingId[] }
  /**
   * A station whose catchment covers the building, nearest to `towards` first.
   * Sites that would also cover `otherEndId`, the building at the far end of
   * the railway, come last: one station serving both ends leaves the train
   * nothing to carry.
   */
  | { readonly kind: 'serving'; readonly servedId: BuildingId; readonly towards: TileCoordinate; readonly otherEndId: BuildingId }
  /** Within a short walk of every one of the buildings (a cottage near work and food). */
  | { readonly kind: 'withinWalkOf'; readonly buildingIds: readonly BuildingId[] }
  /** Outside the storehouse's catchment but not far beyond it: a producer for the first railway to fetch from. */
  | { readonly kind: 'beyondReachOf'; readonly storehouseId: BuildingId }
  /** As near the tile as the building can stand (a harbour facing the other island). */
  | { readonly kind: 'nearTile'; readonly tile: TileCoordinate };

export type GuidanceAction =
  /** Start placing the building, with the camera over the best site for it. */
  | {
      readonly kind: 'build';
      readonly buildingKind: BuildingKind;
      readonly islandId: IslandId;
      readonly purpose: SitePurpose;
    }
  /** Lay track between the two stations at once. */
  | { readonly kind: 'connectStations'; readonly fromStationId: BuildingId; readonly toStationId: BuildingId }
  /** Open a sea route between the two harbours at once. */
  | { readonly kind: 'chartSeaRoute'; readonly fromHarbourId: BuildingId; readonly toHarbourId: BuildingId }
  /** Set what the ship loads in one direction, then show the route. */
  | {
      readonly kind: 'loadShip';
      readonly seaRouteId: SeaRouteId;
      readonly direction: SeaRouteDirection;
      readonly resources: readonly ResourceKind[];
    }
  /** Show the building, so its panel can explain. */
  | { readonly kind: 'inspect'; readonly buildingId: BuildingId }
  /** Offer to demolish the building (a full refund) so it can be built somewhere better. */
  | { readonly kind: 'demolish'; readonly buildingId: BuildingId };

/** How the advice should look: a step to take, something wrong, or just a matter of waiting. */
export type AdviceTone = 'step' | 'problem' | 'waiting';

/** Names every kind of advice, so tests and the interface can tell them apart without reading words. */
export type AdviceId =
  | 'buildLumberCamp'
  | 'buildFarm'
  | 'buildCottageForWorkplace'
  | 'buildCottageForMoreWorkers'
  | 'buildStationAtProducer'
  | 'buildStationAtStorehouse'
  | 'connectStations'
  | 'goodsNotCollected'
  | 'nobodyWorksThere'
  | 'cottageOutOfReachOfFood'
  | 'storesOutOfFood'
  | 'buildProducerForRailway'
  | 'buildHarbourAtHome'
  | 'buildHarbourOverseas'
  | 'chartSeaRoute'
  | 'loadShipOutbound'
  | 'loadShipReturn'
  | 'shipOnlyFood'
  | 'buildIronMine'
  | 'buildSmelter'
  | 'smelterWaitingForInputs'
  | 'savingUp'
  | 'buildProducerForShortfall'
  | 'shipBringsSupplies'
  | 'noFoodToShip'
  | 'goodsGoingBothWays'
  | 'demolishToRecover'
  | 'waitForConstruction'
  | 'waitForSettlers'
  | 'settlersHeldBack'
  | 'morePeopleThanPosts'
  | 'morePostsThanPeople'
  | 'pantriesRefilling'
  | 'longCommute'
  | 'nobodyFreeToBuild'
  | 'waitForWood'
  | 'waitForFood'
  | 'waitForCargo'
  | 'waitForOre'
  | 'waitForIron'
  | 'allGoalsReached';

export interface Advice {
  readonly id: AdviceId;
  readonly text: string;
  readonly tone: AdviceTone;
  /** The building the advice is about; a tap brings the camera to it. */
  readonly subjectId: BuildingId | null;
  /** What a tap does; null when there is nothing to do but wait. */
  readonly action: GuidanceAction | null;
}
