// What the goal guidance says to the player: one piece of advice at a time,
// in words from the text catalogue, with the action a tap on it performs.
// Actions are plain data, so the interface can carry them out and a test
// can follow them exactly as a player would.

import type { BuildingKind, ResourceKind, VesselKind, WagonKind } from '../../game-data';
import type { BuildingId, IslandId, SeaRouteDirection, SeaRouteId, TileCoordinate, LoopTrainId } from '../../simulation';

/** Where a suggested building should stand, so its job gets done. Hubs are depots, harbours or stations, by id. */
export type SitePurpose =
  /** In the cart reach of every one of these hubs, so they collect its goods or supply it; nearest the first. */
  | { readonly kind: 'collectedBy'; readonly hubIds: readonly string[] }
  /** In the hub's cart reach but beyond each of the others': goods only a train can fetch. */
  | { readonly kind: 'collectedOnlyBy'; readonly hubId: string; readonly beyondHubIds: readonly string[] }
  /** Beyond every hub's reach, but where the road the game suggests would bring it in; nearest the first hub. */
  | { readonly kind: 'whereARoadBringsItIn'; readonly hubIds: readonly string[] }
  /** In the carts' reach of the producer, but only thanks to a road; as near the tile as can be. */
  | { readonly kind: 'servedByTheRoadOf'; readonly producerId: string; readonly near: TileCoordinate }
  /** Within a short walk of every one of these places (a cottage near work and food); nearest the first. */
  | { readonly kind: 'withinWalkOf'; readonly placeIds: readonly string[] }
  /** As near the tile as the building can stand. */
  | { readonly kind: 'nearTile'; readonly tile: TileCoordinate }
  /** A harbour or airship dock with the most ore in its carts' reach, so a mine can stand beside it. */
  | { readonly kind: 'besideOre' };

export type GuidanceAction =
  /** Start placing the building, with the camera over the best site for it. */
  | {
      readonly kind: 'build';
      readonly buildingKind: BuildingKind;
      readonly islandId: IslandId;
      readonly purpose: SitePurpose;
    }
  /**
   * Take up the track tool, the camera over `from` where the line starts,
   * with `towards` (a far point to draw out past) and `backTo` (where to
   * bring the line back so it wakes) ringed. The player draws the line.
   */
  | { readonly kind: 'drawTrack'; readonly from: TileCoordinate; readonly towards: TileCoordinate; readonly backTo: TileCoordinate }
  /** Put a station on the tile of finished track. */
  | { readonly kind: 'placeStation'; readonly tile: TileCoordinate }
  /** Lay a road along the tiles (the road the game suggests). */
  | { readonly kind: 'layRoad'; readonly drawnTiles: readonly TileCoordinate[] }
  /** Buy a train with these wagons, set on the track near the tile. */
  | { readonly kind: 'buyTrain'; readonly islandId: IslandId; readonly wagons: readonly WagonKind[]; readonly nearTile: TileCoordinate }
  /** Change a train's wagons. */
  | { readonly kind: 'setTrainWagons'; readonly trainId: LoopTrainId; readonly wagons: readonly WagonKind[] }
  /** Open a sea route between the two harbours at once, or an air route between two airship docks. A steamship's unless `vessel` says otherwise. */
  | { readonly kind: 'chartSeaRoute'; readonly fromHarbourId: BuildingId; readonly toHarbourId: BuildingId; readonly vessel?: VesselKind }
  /** Set what the ship loads in one direction, then show the route. */
  | {
      readonly kind: 'loadShip';
      readonly seaRouteId: SeaRouteId;
      readonly direction: SeaRouteDirection;
      readonly resources: readonly ResourceKind[];
    }
  /** Rebuild a cottage in place as the better home, and show it. */
  | { readonly kind: 'rebuild'; readonly buildingId: BuildingId; readonly buildingKind: BuildingKind }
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
  | 'buildQuarry'
  | 'buildCottageForWorkplace'
  | 'buildCottageForMoreWorkers'
  | 'layFirstLoop'
  | 'finishTheLine'
  | 'lineCannotWake'
  | 'loopTooTight'
  | 'placeStation'
  | 'waitForTrack'
  | 'buyTrain'
  | 'buildProducerForRailway'
  | 'buildProducerForRoad'
  | 'layRoad'
  | 'layBranch'
  | 'laySideLoopForStation'
  | 'lengthenTrain'
  | 'goodsNotCollected'
  | 'goodsComeByLongHaul'
  | 'freeTrainOnItsWay'
  | 'freeTrainArrived'
  | 'nobodyWorksThere'
  | 'cottageOutOfReachOfFood'
  | 'storesOutOfFood'
  | 'foodRunningShort'
  | 'storesFull'
  | 'cartsBusy'
  | 'buildHarbourAtHome'
  | 'buildHarbourOverseas'
  | 'chartSeaRoute'
  | 'loadShipOutbound'
  | 'loadShipReturn'
  | 'shipOnlyFood'
  | 'buildCottageOverseas'
  | 'buildIronMine'
  | 'buildSmelter'
  | 'smelterWaitingForInputs'
  | 'savingUp'
  | 'buildProducerForShortfall'
  | 'shipBringsSupplies'
  | 'noFoodToShip'
  | 'goodsGoingBothWays'
  | 'demolishToRecover'
  | 'buildingInTheWay'
  | 'harbourOutOfReach'
  | 'waitForConstruction'
  | 'waitForSettlers'
  | 'settlersHeldBack'
  | 'foodComingByTrain'
  | 'foodComingByCart'
  | 'landWorkedOut'
  | 'morePeopleThanPosts'
  | 'morePostsThanPeople'
  | 'pantriesRefilling'
  | 'longCommute'
  | 'nobodyFreeToBuild'
  | 'waitForTrainLoads'
  | 'waitForRoadGoods'
  | 'waitForBranch'
  | 'waitForOre'
  | 'waitForIron'
  | 'buildFishery'
  | 'waitForFish'
  | 'buildCoalMine'
  | 'buildClayPit'
  | 'buildCopperMine'
  | 'buildCrystalMine'
  | 'waitForCoal'
  | 'waitForClay'
  | 'waitForCopper'
  | 'waitForCrystal'
  | 'homeHarbourCutOff'
  | 'homeHarbourFarFromStores'
  | 'buildSteelworks'
  | 'steelworksWaitingForInputs'
  | 'ironCutOff'
  | 'buildAnotherLumberCamp'
  | 'waitForSteel'
  | 'buildBrickworks'
  | 'brickworksWaitingForInputs'
  | 'brickworksCutOff'
  | 'foodCutOff'
  | 'waitForBricks'
  | 'rebuildCottage'
  | 'buildTownhouse'
  | 'waitForTownhouses'
  | 'buildBrassworks'
  | 'brassworksWaitingForInputs'
  | 'brassworksCutOff'
  | 'waitForBrass'
  | 'buildClockTower'
  | 'saveForTheAirship'
  | 'goalStalled'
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
