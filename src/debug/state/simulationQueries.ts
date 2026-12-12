// The simulation's own rule functions that the debug window asks, gathered in
// one place. Most come through the simulation's public entry point. A few
// that the game itself does not need outside the simulation (the train
// loading rule, finishing a step of works) are taken from their modules
// directly: a debugging tool must show and use the rules as they are
// applied, not a second copy of them that could drift.

export {
  buildersOnSite,
  buildersOnWorks,
  cargoAboardUnits,
  cargoCapacityOf,
  cartViewOf,
  completeConstruction,
  constructionWorkRate,
  cottageForNextSettler,
  currentMilestone,
  currentSaveFormatVersion,
  groundHarvestedBy,
  hasStorehouseAccess,
  hubsInReach,
  isBuilder,
  isStationOnBranch,
  isUnderConstruction,
  islandStorageTotals,
  lapSeconds,
  loadGameFromJson,
  mayUnloadAt,
  moveResidentsIn,
  placesServedBy,
  railwayThroughput,
  resourcesShippedFrom,
  roadTilesOnIsland,
  saveGameToJson,
  secondsBetweenSettlersOn,
  serviceOf,
  spareBedsOn,
  stockOutlookOf,
  stationHasTrainService,
  stationsAhead,
  timingForTrain,
  totalSeconds,
  trackSummary,
  trainCallsAt,
  whatHoldsSettlersBack,
  workWaitingForHands,
  workedTilesOf,
  workersOnSite,
  worksNeedBuilders,
  worksProgress,
  worksSiteTile,
  worksWorkRate,
} from '../../simulation';
export { loadCargoAt, unloadCargoAt } from '../../simulation/trains/trainCargo';
export { advanceWorks } from '../../simulation/works/worksSystem';
export { whyPostsAreEmpty, whyWorkerHasNoJob } from '../../interface/queries/staffing';
