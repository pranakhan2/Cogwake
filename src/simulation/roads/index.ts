// Public entry point of roads, walking and hand carts (docs/RAILWAY_AND_ROADS.md,
// "Roads, carts and walking"). Not yet wired into the running game.
//
// Design note: how this plugs in
// ------------------------------
// - GameState gains `roads: RoadNetwork` and `carts: CartFleet`; the
//   Simulation keeps one CartReachCache beside the state (not saved).
// - Each tick a cart system builds CartPlaces from the buildings (complete
//   depots and harbours as 'storehouse', each railway station as 'station',
//   complete producers as 'workplace', everything else as 'other'), calls
//   advanceCarts(cache.view(world, places), state.carts, tickSeconds), counts
//   each fetch delivery into a storehouse in resourcesDeliveredToStorehouses,
//   and puts stranded loads into the island's nearest storehouse. This
//   replaces economy/localDeliverySystem and economy/catchment.
// - Walking uses the same grid at walking pace (walking.ts) with a range in
//   seconds, replacing population/walkingPaths' tile counts.
// - Food: residents walk to fetch it, as now, from a storehouse or station
//   platform within walkingRangeSeconds; carts do not serve cottages.
// - Train cargo: "what a station serves" is placesServedBy(view, station);
//   its storehouse access is a storehouse among them; the platform goods
//   trains want are the station place's `wants`.

export * from './roadState';
export * from './roadPlan';
export { planRoad, roadCostOf, type RoadPlanOptions } from './roadPlanning';
export { layRoad, roadBuildSteps, type LayRoadResult, type RoadBuildStep } from './layRoad';
export * from './roadRemoval';
export { roadAlignmentAt, roadAlignmentLookup } from './roadAlignment';
export { buildTravelGrid, stepSeconds, type TravelGrid, type TravelCell, type TravelGridSources } from './travelGrid';
export * from './travelSearch';
export * from './timedPath';
export * from './walking';
export * from './cartPlaces';
export * from './cartState';
export { CartReachCache, CartView, type TravelWorld } from './cartReach';
export { hubsInReach, type HubInReach } from './cartService';
export { advanceCarts, type CartTickReport } from './cartMovement';
export type { CartDelivery } from './cartTrips';
export type { StrandedLoad } from './cartRecovery';
export * from './cartQueries';
export { suggestRoad, type RoadSuggestion } from './roadSuggestion';
