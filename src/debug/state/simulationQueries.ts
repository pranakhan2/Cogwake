// The simulation's own rule functions that the debug window asks, gathered in
// one place. Most come through the simulation's public entry point. A few
// that the game itself does not need outside the simulation (finishing a
// step of works) are taken from their modules
// directly: a debugging tool must show and use the rules as they are
// applied, not a second copy of them that could drift.

export {
  buildersOnSite,
  buildersOnWorks,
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
  isUnderConstruction,
  islandStorageTotals,
  loadGameFromJson,
  moveResidentsIn,
  placesServedBy,
  resourcesShippedFrom,
  roadTilesOnIsland,
  saveGameToJson,
  secondsBetweenSettlersOn,
  serviceOf,
  spareBedsOn,
  stockOutlookOf,
  totalSeconds,
  whatHoldsSettlersBack,
  workWaitingForHands,
  workedTilesOf,
  workersOnSite,
  worksNeedBuilders,
  worksProgress,
  worksSiteTile,
  worksWorkRate,
} from '../../simulation';
export { advanceWorks } from '../../simulation/works/worksSystem';
export { whyPostsAreEmpty, whyWorkerHasNoJob } from '../../interface/queries/staffing';
