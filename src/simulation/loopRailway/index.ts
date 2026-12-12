// Public entry point of the loop railway rules (docs/LOOP_RAILWAY.md): every
// track is a one-way circuit, side loops begin and end on track, and trains
// route themselves by supply and demand. Standalone for now; integration
// will keep one LoopRailway per island and replace the old railway module.

export * from './loopRailwayState';
export * from './loopRailwayEvents';
export * from './circuitPlan';
export { routeCircuit } from './circuitRouting';
export { planCircuit, costOfPieces, type CircuitPlanningOptions, type CircuitRouteInput } from './circuitPlanning';
export { circuitBuildSteps, builtTileCount, type CircuitBuildStep } from './circuitBuildSteps';
export { layCircuit, finishCircuitStep, completeReadyCircuits, cancelCircuit, inputOfPlan, type LayCircuitResult, type CancelledCircuits } from './circuitWorks';
export { previewTrackRemoval, removeTrackStretch, type TrackRemovalPreview, type TrackRemovalResult } from './trackRemoval';
export * from './loopStations';
export * from './trainPurchase';
export { grantFirstTrainIfDue, hasFirstLoopTrainBeenGranted } from './firstTrainGrant';
export { advanceLoopRailway } from './loopRailwayTick';
export { passengerJourney, type PassengerJourney, type PassengerJourneyAnswer, type PassengerJourneyRefusal } from './passengerJourneys';
export { loopRailwayFigures, type LoopRailwayFigures, type LoopRailwaySlowdown } from './railwayFigures';
export { trainActivityOf, type LoopTrainActivityFigures, type LoopTrainErrand, type LoopTrainMotion } from './trainActivity';
export { loopTrackPiecesOf, type LoopTrackPiece } from './loopTrackPieces';
export { loopTrainCarPlacements, type LoopCarPlacement } from './loopCarPlacement';
export { convertOldRailway, type OldRailwayConversion } from './oldRailwayConversion';
export { findNetworkProblems, type NetworkProblem } from './networkInvariant';
export { networkOf, type LoopPieceShape, type TrackNetwork } from './trackNetwork';
export { loopTrainLengthTiles, loopTrainCapacity } from './loopTrainPhysics';
export { networkHoldsTrains, trackNeededByTrains } from './trainCapacity';
export { stationStretchTiles } from './plainStretches';
