// What happens on a railway during a tick that the rest of the game reacts
// to: trains arriving at and about to leave stations. Cargo and passenger
// handling listen for these (see cargoInterface).

import type { RailwayStationId, TrainId } from './railwayState';

export type RailwayEvent =
  /** The train has just stopped at the station: unload, and set down passengers. */
  | { readonly kind: 'trainArrived'; readonly trainId: TrainId; readonly stationId: RailwayStationId }
  /** The train is still standing at the station and leaves next tick: load for the stations ahead. */
  | { readonly kind: 'trainDeparting'; readonly trainId: TrainId; readonly stationId: RailwayStationId };
