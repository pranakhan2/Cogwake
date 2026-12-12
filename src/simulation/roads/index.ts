// Public entry point of roads, walking and hand carts (docs/GAME_DESIGN.md,
// section 8, "Roads, carts and walking"). The GameState keeps the roads in
// `roads` and the carts in `carts`; economy/cartSystem runs the carts each
// tick over the places travel/transportPlaces builds from the buildings and
// stations, and the travel searches are kept beside the state (see
// travel/travelNetwork).

export * from './roadState';
export * from './roadPlan';
export { planRoad, roadCostOf, type RoadPlanOptions } from './roadPlanning';
export { layRoad, roadBuildSteps, type LayRoadResult, type RoadBuildStep } from './layRoad';
export * from './roadRemoval';
export { roadAlignmentAt, roadAlignmentLookup } from './roadAlignment';
export { buildTravelGrid, stepSeconds, type TravelGrid, type TravelCell, type TravelGridSources } from './travelGrid';
export * from './travelSearch';
export { secondsThroughDoors, withPlaceAt } from './doorReach';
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
export { routeRoad, type RoadRoute } from './roadRouting';
export { roadStretchBetween, type RoadStretch } from './roadStretch';
