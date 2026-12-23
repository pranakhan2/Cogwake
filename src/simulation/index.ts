// Public entry point of the simulation for the interface, the 3D world and
// the debug window. Everything here reads the GameState or submits commands;
// the world changes only through executeCommand (via the Simulation).
//
// The railway, roads and terrain modules are re-exported whole: their
// types, the pure planners the commands use, and their queries. Their
// functions that change a LoopRailway or RoadNetwork (layStretch,
// removeTrackStretch, placeLoopStation, buyLoopTrain, layRoad, removeRoad and
// the like) are exported for tests and tools only; the game changes them
// through commands.

// Commands, their typed refusals, and the previews of those that are not building jobs.
export * from './commands';
export type * from './GameState';
export { Simulation, simulationSystemsInOrder } from './Simulation';
export type { SimulationSystem } from './SimulationSystem';
export { loadGameFromJson, saveGameToJson, currentSaveFormatVersion } from './saving/saveGame';
export type { LoadProblem, LoadResult } from './saving/saveGame';

// A new world.
export { createNewGame } from './world/createNewGame';
export { generateWorld, islandIdFor, startingIslandId, type GeneratedWorld } from './world/generateWorld';
export { tileAt, tilesOfIslandOn, allNeighboursOf, edgeNeighboursOf, chebyshevDistanceTiles } from './world/tileMap';

// The railway (hand-drawn track, dormant until it closes into one-way circuits; stations; self-routing trains),
// roads, walking and carts, and the land's heights and waterways.
export * from './loopRailway';
export * from './railway';
export * from './roads';
export * from './terrain';
/** What a drawn route asks for, and why one stops short (see routeStretch and routeRoad). */
export type { RouteRequest, RouteStop, RouteStopReason } from './routing/routeTypes';

// Building jobs: what track, a road or a station would cost and why not, and
// how far works under way have got.
export {
  previewStretch,
  previewRoad,
  previewStation,
  islandOfDrag,
  type StretchWorksPreview,
  type RoadWorksPreview,
  type StationWorksPreview,
  type StationPlacementRefusal,
} from './works/worksPreviews';
/** The stretch of track along the finger's trail, and the route for a drawn road, on the live game. */
export { layStretchCommandFor, planDrawnStretch, routeStretchFor, routeRoadFor, sideLoopRouterFor, stationTilesOnceLaid } from './works/routePreviews';
export { worksProgress, worksWorkRate, isWaitingForWorks } from './works/worksSystem';
/** The tile builders walk to for the step under way (null if the works have no land tile left). */
export { worksSiteTile } from './works/worksSite';
/**
 * Tiles promised to works still being built, as "column,row" keys (pass null
 * to include every works), and the ground track and roads are planned on.
 */
export { reservedTileKeysExcept, trackGroundOf, roadGroundOf } from './works/worksGround';

// Trains in the running game: finding them and what they can carry.
export { findTrain, findStation, type FoundTrain, type FoundStation } from './trains/trainLookup';
export { goodsTrainsOf, passengerTrainsOf, hasGoodsService, canRideBetween } from './trains/trainService';
/** Goods at a station: in its yard for carts, and on its platform for trains. */
export { goodsAtStation } from './trains/platformExchange';
/** How long a passenger rides between two stations, as a train runs it; null if no train could. */
export { rideSecondsBetween } from './population/journeyPlanner';

// Carts and walking as the running game sees them.
export { cartServiceOf, placesServedByHub, suggestRoadFor, walkingReachFromTile, nearestStorehouseByCart } from './travel/transportQueries';
/** The world as carts see it now, stations' wants included; make a new one after anything changes. */
export { cartViewOf, travelGridOf } from './travel/travelNetwork';
/** Whether a building on a site would cut a cottage, building or hub off from what it reaches now. */
export { siteCutOffTest, gridWithPlacesAt, withPlannedTrack } from './travel/siteCutOffs';
/** Whether a station's carts reach a storehouse, so producers it serves may send goods by train. */
export { hasStorehouseAccess } from './travel/stationDemand';

// The land's own resources: what each tile holds, each producer's working
// area, and whether the land will hold at the rate it is being worked.
export { groundHarvestedBy, groundRuleFor, shareOfFullOnTile, amountOnTile, tileIndexOf } from './naturalResources/groundRules';
export { harvestPaceOf } from './naturalResources/naturalResourceSystem';
export { landInReachOfSite, workedTilesOf, type WorkedTile } from './naturalResources/workingArea';
export { stockOutlookOf, type StockOutlook } from './naturalResources/stockOutlook';

// Sea routes.
export { straightAirPath } from './shipping/airPath';
export { fuelAboard } from './shipping/vesselFuel';
export { berthOf, dockKindFor, vesselKindOf, vesselOf } from './shipping/vessels';
export { seaRoutesUsingHarbour, resourcesShippedFrom } from './shipping/seaRouteQueries';
export { shipPlacement, placementAlongPath, type MapHeading, type RoutePlacement } from './shipping/shipPlacement';

// Storage, progression and statistics.
export { islandStorageTotals, mostStoredOnIsland, storehousesOnIsland } from './economy/islandStorage';
export { canEverBeUnlocked, chainOf, chapterStandingOf, type ChapterStanding } from './progression/chain';
export { currentMilestone, unlockedBuildingKinds, isBuildingUnlocked } from './progression/unlocks';
/** How far the world has come towards a milestone condition, counted goals measured since the goal came on screen. */
export { measureMilestoneCondition } from './progression/milestoneMeasures';
export { emptyStatistics } from './statistics';

// Read-only questions the interface asks so it can explain the rules in the
// same terms the simulation applies them, instead of keeping its own copy.
export { findConstructionPayer } from './economy/constructionPayment';
export type { ConstructionPayer } from './economy/constructionPayment';
export { workersOnSite, workSpeedOf } from './economy/productionSystem';
export { hasItsLandmark, homesHearing, workHurryAt } from './economy/landmarks';
export { isUnderConstruction, isComplete, constructionProgress } from './economy/constructionSites';
export { isBeingRebuilt, rebuildCost, rebuildKindFor, rebuildProgress } from './economy/rebuilding';
export { findRebuildRefusal } from './commands/rebuildBuilding';
export { completeConstruction, constructionWorkRate, companyCrewWorkPerSecond } from './economy/constructionSystem';
export { buildersOnSite, buildersOnWorks, isBuilder, siteNeedsBuilders, worksNeedBuilders } from './population/buildingCrews';
export { commuteSecondsOfWorkersOn, typicalCommuteSeconds } from './population/commuteEstimates';
export {
  whatHoldsSettlersBack,
  spareBedsOn,
  workWaitingForHands,
  secondsBetweenSettlersOn,
  cottageForNextSettler,
  landingPlaceOn,
  hasFoodInReach,
} from './population/settlementSystem';
export type { SettlerHoldUp } from './population/settlementSystem';
export { moveResidentsIn } from './population/housing';
export { hasVacancy, canReachSomeWork } from './population/jobAssignmentSystem';
/** Where a cottage's residents may fetch food on foot: storehouses and station platforms within walking range. */
export { foodHeldIn, foodKinds, holdsVariedFood, makesFood } from './population/foodKinds';
export { isFoodSource, foodSourcesInReach, foodSourcesOn, type FoodSource } from './population/foodSystem';
/** The building or works a worker is employed at, and where it stands. */
export { workSiteOf, workplaceExists, type WorkSite } from './population/workplaces';
