// Public entry point of the simulation for the presentation and interface layers.

export * from './commands';
export type * from './GameState';
export { Simulation, simulationSystemsInOrder } from './Simulation';
export type { SimulationSystem } from './SimulationSystem';
export { loadGameFromJson, saveGameToJson, currentSaveFormatVersion } from './saving/saveGame';
export type { LoadProblem, LoadResult } from './saving/saveGame';
export { createNewGame } from './world/createNewGame';
export { islandIdFor } from './world/generateWorld';
export { tileAt, allNeighboursOf, edgeNeighboursOf, chebyshevDistanceTiles } from './world/tileMap';
export { islandStorageTotals, storehousesOnIsland } from './economy/islandStorage';
export { currentMilestone, unlockedBuildingKinds, isBuildingUnlocked } from './progression/unlocks';
export { trainLinesStoppingAt, seaRoutesUsingHarbour, isTileUnderTrack } from './transport/transportQueries';
export { trainCarPlacements, shipPlacement } from './transport/vehiclePlacement';
export { trainRouteTiles, stopDistancesAlongRoute } from './transport/trainRoute';
export type { MapHeading, RoutePlacement } from './transport/trainRoute';

// Read-only questions the interface asks so it can explain the rules in the
// same terms the simulation applies them, instead of keeping its own copy.
export { findConstructionPayer } from './economy/constructionPayment';
export type { ConstructionPayer } from './economy/constructionPayment';
export { buildingsServing, isStationWithTrainService } from './economy/catchment';
export { workersOnSite, workSpeedOf } from './economy/productionSystem';
export { isUnderConstruction, isComplete, constructionProgress } from './economy/constructionSites';
export { completeConstruction, constructionWorkRate, companyCrewWorkPerSecond } from './economy/constructionSystem';
export { buildersOnSite, isBuilder, siteNeedsBuilders } from './population/buildingCrews';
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
export { hasVacancy } from './population/jobAssignmentSystem';
export { isFoodSource } from './population/foodSystem';
export { walkingReachFrom, walkingDistanceTo } from './population/walkingPaths';
export type { WalkingReach } from './population/walkingPaths';
export { resourcesShippedFrom } from './transport/transportQueries';
export { storehousesServedBy, consumersServedBy } from './transport/stopService';
