// Public entry point of the railway's shared ground rules: tile steps and
// edges, the ground track is laid on, and the survey world generation uses
// to promise every island room for a loop. The railway itself (one-way
// circuits, stations and self-routing trains) is in loopRailway.

export * from './trackGround';
export { stepFrom, type TileEdge } from './tileSteps';
export { findLoopNearSites, type SurveySite } from './loopSurvey';
