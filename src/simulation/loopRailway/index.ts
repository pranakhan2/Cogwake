// Public entry point of the loop railway rules (docs/LOOP_RAILWAY.md): the
// player lays track by hand, a stretch at a time; it stays dormant until it
// is brought round into a closed circuit and wakes, every circuit one-way;
// trains route themselves by supply and demand. The game keeps one LoopRailway per
// island (GameState.railways); src/simulation/trains connects it to carts,
// workers and the works system.

export * from './loopRailwayState';
export * from './loopRailwayEvents';
export * from './stretchPlan';
export { routeStretch, stretchGroundOf } from './stretchRouting';
export { planStretch, costOfTrackTiles, type StretchPlanningOptions } from './stretchPlanning';
export { layStretch, finishStretchStep, cancelStretch, stretchBuildSteps, type LayStretchResult, type StretchBuildStep, type CancelledStretch } from './stretchWorks';
export { dormantLineThrough, dormantLinesOf, isOpenEnd, type DormantLine } from './dormantLines';
export { wakeReadyTrack, wakingOutlookOf, wakingContextOf, type WakingOutlook, type WakingRefusal, type WakingRefusalReason } from './waking';
export { previewTrackRemoval, removeTrackStretch, type TrackRemovalPreview, type TrackRemovalResult } from './trackRemoval';
export * from './loopStations';
export * from './trainPurchase';
export * from './steelLocomotive';
export { grantFirstTrainIfDue, hasFirstLoopTrainBeenGranted } from './firstTrainGrant';
export { advanceLoopRailway } from './loopRailwayTick';
export { passengerJourney, type PassengerJourney, type PassengerJourneyAnswer, type PassengerJourneyRefusal } from './passengerJourneys';
export { loopRailwayFigures, type LoopRailwayFigures, type LoopRailwaySlowdown } from './railwayFigures';
export { trainActivityOf, type LoopTrainActivityFigures, type LoopTrainErrand, type LoopTrainMotion } from './trainActivity';
export { loopTrackPiecesOf, type LoopTrackPiece } from './loopTrackPieces';
export { loopTrainCarPlacements, loopTrainPointBehindFront, type LoopCarPlacement } from './loopCarPlacement';
export { convertOldRailway, type OldRailwayConversion } from './oldRailwayConversion';
export { findNetworkProblems, type NetworkProblem } from './networkInvariant';
export { networkOf, type LoopPieceShape, type TrackNetwork } from './trackNetwork';
export { loopTrainLengthTiles, loopTrainCapacity } from './loopTrainPhysics';
export { networkHoldsTrains, trackNeededByTrains } from './trainCapacity';
export { stationStretchTiles } from './plainStretches';
export { dormantTileKeys, everyTrackTile, isCrossableTrack, setLevelCrossing, trackPieceFinder, trackTileKeys } from './trackLookup';
export { passengerJourneyBetween, type PassengerJourneyChoice, type StationChoice } from './passengerJourneys';
export { routeTablesOf, secondsBetweenStations, type RouteTables } from './routeTables';
