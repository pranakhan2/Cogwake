// Public entry point of the hand-drawn railway rules (docs/GAME_DESIGN.md,
// section 8). The GameState keeps one Railway per island in `railways`;
// commands change them (see commands/) and trains/railwaySystem runs them.

export * from './railwayState';
export * from './railwayEvents';
export * from './trackGround';
export * from './trackPlan';
export { planTrack, costOf } from './trackPlanning';
export { layTrack, trackBuildSteps, type LayTrackResult, type TrackBuildStep } from './layTrack';
export * from './trackRemoval';
export * from './stations';
export * from './trainPurchase';
export { grantFirstTrains, hasFirstTrainBeenGranted } from './firstTrainGrant';
export * from './trainRefit';
export { advanceRailway } from './trainMovement';
export * from './loopCirculation';
export { lapSeconds, sectionTimes, stationsAhead, referenceTrainForTiming, timingForTrain, type TrainForTiming, type SectionTime, type StationCall } from './railwayQueries';
export * from './stationTravel';
export * from './railwayPanel';
export * from './carPlacement';
export * from './cargoInterface';
export * from './railwayCapacity';
export { describeLayout, mainLineEnds, allTrackTiles, type RailwayLayout, type TrackPlace } from './railwayLayout';
export { trackPiecesOf, trackPieceAt, type TrackPiece, type TrackPieceShape } from './trackPieces';
export { trainLengthTiles, trainWeightTonnes, emptyTrainWeightTonnes, stepSpeedTilesPerSecond } from './trainPhysics';
export { findRailwayProblems, type RailwayProblem } from './railwayIntegrity';
export { keepTrainsOnTrack, type TrackChangeOutcome } from './trackChangeRecovery';
export { findLoopNearSites, type SurveySite } from './loopSurvey';
export { setLevelCrossing } from './levelCrossings';
export type { TileEdge } from './tileSteps';
export { routeTrack, type TrackRoute } from './trackRouting';
export { trackStretchBetween } from './trackStretch';
