// The simulation's own rule functions that the debug window asks, gathered in
// one place. Most come through the simulation's public entry point. A few
// that the game itself does not need outside the simulation (what a train
// stop keeps in stock for its consumers, the loading rule itself) are taken
// from their modules directly: a debugging tool must show the rules as they
// are applied, not a second copy of them that could drift.

export {
  buildingsServing,
  buildersOnSite,
  consumersServedBy,
  constructionWorkRate,
  completeConstruction,
  cottageForNextSettler,
  currentMilestone,
  currentSaveFormatVersion,
  isStationWithTrainService,
  isUnderConstruction,
  islandStorageTotals,
  loadGameFromJson,
  moveResidentsIn,
  resourcesShippedFrom,
  saveGameToJson,
  spareBedsOn,
  storehousesServedBy,
  trainLinesStoppingAt,
  stopDistancesAlongRoute,
  whatHoldsSettlersBack,
  workWaitingForHands,
  secondsBetweenSettlersOn,
  workersOnSite,
} from '../../simulation';
export {
  consumerTargetAtStop,
  hasStorehouseAccess,
  receivingPlaceOf,
  stockAtStop,
} from '../../simulation/transport/stopService';
export { loadCargoAt } from '../../simulation/transport/trainLoading';
export { pathLengthTiles } from '../../simulation/population/walkingPaths';
export { whyPostsAreEmpty, whyWorkerHasNoJob } from '../../interface/queries/staffing';
