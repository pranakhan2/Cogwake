// Public entry point of the simulation for the interface, the 3D world and
// the debug window. Everything here reads the GameState or submits commands;
// the world changes only through executeCommand (via the Simulation).
//
// The railway, roads and terrain modules are re-exported whole: their
// types, the pure planners the commands use, and their queries. Their
// functions that change a Railway or RoadNetwork (layTrack, removeTrack,
// placeStation, buyTrain, layRoad, removeRoad and the like) are exported for
// tests and tools only; the game changes them through commands.

// Commands, their typed refusals, and the previews of those that are not building jobs.
export * from './commands';
export type * from './GameState';
export { Simulation, simulationSystemsInOrder } from './Simulation';
export type { SimulationSystem } from './SimulationSystem';
export { loadGameFromJson, saveGameToJson, currentSaveFormatVersion } from './saving/saveGame';
export type { LoadProblem, LoadResult } from './saving/saveGame';

// A new world.
export { createNewGame } from './world/createNewGame';
export { generateWorld, islandIdFor, type GeneratedWorld } from './world/generateWorld';
export { tileAt, allNeighboursOf, edgeNeighboursOf, chebyshevDistanceTiles } from './world/tileMap';

// The railway (track, stations, trains, movement, the railway panel), roads,
// walking and carts, and the land's heights and waterways.
export * from './railway';
export * from './roads';
export * from './terrain';
/** What a drawn route asks for, and why one stops short (see routeTrack and routeRoad). */
export type { RouteRequest, RouteStop, RouteStopReason } from './routing/routeTypes';

// Building jobs: what track, a road or a station would cost and why not, and
// how far works under way have got.
export {
  previewTrack,
  previewRoad,
  previewStation,
  islandOfDrag,
  type TrackWorksPreview,
  type RoadWorksPreview,
  type StationWorksPreview,
  type StationPlacementRefusal,
} from './works/worksPreviews';
/** The route the game works out for drawn track or road, on the live game (see routeTrack and routeRoad). */
export { routeTrackFor, routeRoadFor } from './works/routePreviews';
export { worksProgress, worksWorkRate, isWaitingForWorks } from './works/worksSystem';
/** The tile builders walk to for the step under way (null if the works have no land tile left). */
export { worksSiteTile } from './works/worksSite';
/**
 * Tiles promised to works still being built, as "column,row" keys (pass null
 * to include every works), and the ground track and roads are planned on.
 */
export { reservedTileKeysExcept, trackGroundOf, roadGroundOf } from './works/worksGround';

// Trains in the running game: finding them and which stations they serve.
export { findTrain, findStation, type FoundTrain, type FoundStation } from './trains/trainLookup';
export { trainCallsAt, stationHasTrainService, isStationOnBranch, passengerTrainsBetween, goodsTrainsBetween } from './trains/trainService';
/** How long a passenger rides between two stations, by the quickest train that serves both; null if none does. */
export { rideSecondsBetween } from './population/journeyPlanner';

// Carts and walking as the running game sees them.
export { cartPlacesOf, cartServiceOf, placesServedByHub, suggestRoadFor, walkingReachFromTile, nearestStorehouseByCart } from './travel/transportQueries';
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
export { seaRoutesUsingHarbour, resourcesShippedFrom } from './shipping/seaRouteQueries';
export { shipPlacement, placementAlongPath, type MapHeading, type RoutePlacement } from './shipping/shipPlacement';

// Storage, progression and statistics.
export { islandStorageTotals, storehousesOnIsland } from './economy/islandStorage';
export { completedGoalCount, currentMilestone, unlockedBuildingKinds, isBuildingUnlocked } from './progression/unlocks';
/** How far the world has come towards a milestone condition, counted goals measured since the goal came on screen. */
export { measureMilestoneCondition } from './progression/milestoneMeasures';
export { emptyStatistics } from './statistics';

// Read-only questions the interface asks so it can explain the rules in the
// same terms the simulation applies them, instead of keeping its own copy.
export { findConstructionPayer } from './economy/constructionPayment';
export type { ConstructionPayer } from './economy/constructionPayment';
export { workersOnSite, workSpeedOf } from './economy/productionSystem';
export { isUnderConstruction, isComplete, constructionProgress } from './economy/constructionSites';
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
export { isFoodSource, foodSourcesInReach, foodSourcesOn, type FoodSource } from './population/foodSystem';
/** The building or works a worker is employed at, and where it stands. */
export { workSiteOf, workplaceExists, type WorkSite } from './population/workplaces';
