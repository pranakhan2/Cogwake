// Public entry point of the hand-drawn railway rules (docs/RAILWAY_AND_ROADS.md).
// Not yet wired into the running game; see the report of the railway phase
// for how integration adds it to the GameState and the systems.

export * from './railwayState';
export * from './railwayEvents';
export * from './trackGround';
export * from './trackPlan';
export { planTrack, costOf } from './trackPlanning';
export { layTrack, trackBuildSteps, type LayTrackResult, type TrackBuildStep } from './layTrack';
export * from './trackRemoval';
export * from './stations';
export * from './trainPurchase';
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
